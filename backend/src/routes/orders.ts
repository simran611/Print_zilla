import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { OrderStatus, PaymentMethodType, PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import {
  type AppEnv,
  isInsecureDevSecret,
  isProductionRuntime,
} from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { enforceRateLimit } from '../middleware/rateLimit.js';
import {
  calculateRewardPointsEarned,
  validateAndComputeCoupon,
} from '../services/commerceFeatures.js';
import { isEmailGatewayConfigured } from '../services/notificationGateway.js';
import {
  dispatchUserNotification,
  notifyStudioAdmins,
  type NotificationGatewayConfig,
  type VapidConfig,
} from '../services/notificationService.js';
import { calculateWeightBasedPricePaise } from '../services/pricingEngine.js';
import {
  createRazorpayOrder,
  fetchRazorpayPayment,
  getEffectiveRazorpayWebhookSecret,
  getRazorpayMode,
  isRazorpayConfigured,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  type RazorpayConfig,
} from '../services/razorpayService.js';
import { recordTamperAttempt, rejectTamperedPayloadFields } from '../services/securityGuard.js';
import { isSmsGatewayConfigured } from '../services/smsService.js';
import {
  enforceAdminAccess,
  getOptionalAuthUser,
  requireActiveSession,
} from '../utils/auth.js';
import {
  calculateDeliveryFeePaise,
  getStoreDeliveryConfig,
} from '../services/deliveryConfig.js';
import {
  hasAdminManualPriceOverride,
  matchSizeVariantTier,
  resolveAuthoritativeLinePricing,
  resolvePricingPolicyKind,
} from '../services/sizePricingPolicy.js';

const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z.string().trim().min(6).max(32),
  street: z.string().trim().min(3).max(500),
  landmark: z.string().trim().max(255).optional().nullable(),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  pinCode: z.string().trim().min(4).max(16),
  label: z.string().trim().max(32).optional(),
});

const placeOrderSchema = z
  .object({
    paymentMethod: z.enum(['UPI', 'CARD', 'COD', 'NETBANKING']),
    addressId: z.string().uuid().optional(),
    shippingAddress: shippingAddressSchema.optional(),
    referralCode: z.string().trim().max(64).optional(),
    couponCode: z.string().trim().max(48).optional(),
    isGift: z.boolean().optional().default(false),
    giftMessage: z.string().trim().max(300).optional(),
    gstin: z.string().trim().max(24).optional(),
    deferCartClear: z.boolean().optional().default(false),
    items: z
      .array(
        z
          .object({
            productId: z.string().uuid(),
            variantSku: z.string().trim().max(120).optional(),
            sizeLabel: z.string().trim().max(80).optional(),
            colorName: z.string().trim().max(80).optional(),
            quantity: z.coerce.number().int().min(1).max(20),
            customWeightGrams: z.coerce.number().int().min(5).max(5000).optional(),
            customNote: z.string().trim().max(500).optional(),
          })
          .strict()
      )
      .optional(),
  })
  .strict();

const confirmPaymentSchema = z.object({
  provider: z.string().trim().max(40).default('razorpay'),
  providerOrderId: z.string().trim().max(160).optional(),
  providerPaymentId: z.string().trim().max(160).optional(),
  signature: z.string().trim().max(256).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum([
    'ORDER_PLACED',
    'PRINTING',
    'QUALITY_INSPECTION',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
  ]),
  trackingNumber: z.string().trim().max(120).optional(),
  courierName: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

function generateOrderNumber(): string {
  const num = 100000 + crypto.randomInt(899999);
  return `#PZ${num}`;
}

function buildOrderLookupWhere(rawIdentifier: string) {
  const trimmed = rawIdentifier.trim();
  const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);
  return {
    deletedAt: null,
    OR: isUuid
      ? [{ id: trimmed }, { orderNumber: normalized }, { orderNumber: trimmed }]
      : [{ orderNumber: normalized }, { orderNumber: trimmed }],
  };
}

function formatEstimatedDelivery(): Date {
  return new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
}

function serializeOrder(order: {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: string;
  paymentMethod: PaymentMethodType;
  subtotalMrpPaise: number;
  discountPaise: number;
  couponCode?: string | null;
  couponDiscountPaise?: number;
  deliveryFeePaise: number;
  totalAmountPaise: number;
  isGift?: boolean;
  giftMessage?: string | null;
  gstin?: string | null;
  shippingAddressSnapshot: unknown;
  estimatedDeliveryDate: Date | null;
  trackingNumber: string | null;
  courierName: string | null;
  createdAt: Date;
  items: Array<{
    id: string;
    productId: string | null;
    productNameSnapshot: string;
    imageUrlSnapshot: string | null;
    sizeSnapshot: string | null;
    colorSnapshot: string | null;
    materialSnapshot: string | null;
    customWeightGrams?: number | null;
    customNote: string | null;
    quantity: number;
    unitMrpPaise: number;
    unitPricePaise: number;
  }>;
  statusHistory?: Array<{
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    note: string | null;
    createdAt: Date;
  }>;
  returnRequests?: Array<{
    id: string;
    type: string;
    reason: string;
    status: string;
    adminNote: string | null;
    createdAt: Date;
  }>;
}) {
  return {
    id: order.orderNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    subtotalMrpInr: Math.round(order.subtotalMrpPaise / 100),
    discountInr: Math.round(order.discountPaise / 100),
    couponCode: order.couponCode ?? null,
    couponDiscountInr: Math.round((order.couponDiscountPaise ?? 0) / 100),
    deliveryFeeInr: Math.round(order.deliveryFeePaise / 100),
    totalAmount: Math.round(order.totalAmountPaise / 100),
    isGift: Boolean(order.isGift),
    giftMessage: order.giftMessage ?? null,
    gstin: order.gstin ?? null,
    address: order.shippingAddressSnapshot,
    estimatedDelivery: order.estimatedDeliveryDate
      ? order.estimatedDeliveryDate.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '3–5 business days',
    trackingNumber: order.trackingNumber,
    courierName: order.courierName,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.productNameSnapshot,
      imageUrl: item.imageUrlSnapshot,
      selectedSize: item.sizeSnapshot ?? 'Standard',
      selectedColor: item.colorSnapshot ?? 'Obsidian Black',
      material: item.materialSnapshot ?? 'PLA+',
      customWeightGrams: item.customWeightGrams ?? undefined,
      customNote: item.customNote ?? undefined,
      quantity: item.quantity,
      unitPriceInr: Math.round(item.unitPricePaise / 100),
      unitMrpInr: Math.round(item.unitMrpPaise / 100),
    })),
    statusHistory: order.statusHistory?.map((h) => ({
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    })),
    returnRequests: order.returnRequests?.map((r) => ({
      id: r.id,
      type: r.type,
      reason: r.reason,
      status: r.status,
      adminNote: r.adminNote,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function registerOrderRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  options: {
    env?: AppEnv;
    redis?: Redis;
    jwtSecret: string;
    paymentWebhookSecret: string;
    requireAdminAuth: boolean;
    vapid?: VapidConfig;
    razorpay?: RazorpayConfig;
    gateway?: NotificationGatewayConfig;
  }
) {
  const { env, redis, jwtSecret, paymentWebhookSecret, requireAdminAuth, vapid, razorpay, gateway } =
    options;
  const effectiveGateway: NotificationGatewayConfig = gateway ?? { vapid };
  const adminEnvGuard = env ?? {
    NODE_ENV: process.env.NODE_ENV === 'test' ? ('test' as const) : ('production' as const),
    REQUIRE_ADMIN_AUTH: requireAdminAuth,
    AUTH_SECRET: '',
    AUTH_JWT_SECRET: jwtSecret,
  };
  const prodRuntime = env ? isProductionRuntime(env) : process.env.NODE_ENV === 'production';

  app.get('/api/v1/payments/gateway-config', async () => {
    return {
      razorpay: {
        enabled: isRazorpayConfigured(razorpay),
        mode: getRazorpayMode(razorpay),
        keyId: isRazorpayConfigured(razorpay) ? razorpay?.keyId?.trim() ?? null : null,
      },
      notifications: {
        webPushEnabled: Boolean(effectiveGateway.vapid?.publicKey && effectiveGateway.vapid?.privateKey),
        vapidPublicKey: effectiveGateway.vapid?.publicKey?.trim() || null,
        smsProvider: effectiveGateway.sms?.provider ?? 'console',
        smsConfigured: isSmsGatewayConfigured(effectiveGateway.sms),
        emailConfigured: isEmailGatewayConfigured(effectiveGateway.email),
      },
    };
  });

  app.post('/api/v1/coupons/validate', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'coupons_validate',
      max: 10,
      windowMs: 10 * 60 * 1000,
      message: 'Too many discount code attempts. Please try again later.',
    });
    const auth = getOptionalAuthUser(request, jwtSecret);
    const body = z
      .object({
        code: z.string().trim().min(1).max(48),
        subtotalInr: z.coerce.number().min(0).optional(),
        items: z
          .array(
            z.object({
              productId: z.string().uuid(),
              variantSku: z.string().trim().max(120).optional(),
              sizeLabel: z.string().trim().max(80).optional(),
              quantity: z.coerce.number().int().min(1).max(20),
              customWeightGrams: z.coerce.number().int().min(5).max(5000).optional(),
            })
          )
          .optional(),
      })
      .parse(request.body);

    let subtotalPaise = 0;
    const guestTokenHeader = request.headers['x-guest-token'];
    const guestToken =
      typeof guestTokenHeader === 'string' && guestTokenHeader.trim().length >= 8
        ? guestTokenHeader.trim()
        : null;

    if (body.items && body.items.length > 0 && typeof prisma.product?.findMany === 'function') {
      const productIds = Array.from(new Set(body.items.map((i) => i.productId)));
      const dbProducts = await prisma.product.findMany({
        where: { id: { in: productIds }, publishStatus: 'PUBLISHED', deletedAt: null },
        include: {
          category: { select: { slug: true } },
          variants: { where: { deletedAt: null } },
        },
      });
      const byId = new Map(dbProducts.map((p) => [p.id, p]));
      let itemCount = 0;
      let sellingPaise = 0;
      for (const line of body.items) {
        const product = byId.get(line.productId);
        if (!product) continue;
        const variant =
          (line.variantSku
            ? product.variants.find((v) => v.sku === line.variantSku)
            : undefined) ??
          (line.sizeLabel
            ? product.variants.find((v) => v.sizeLabel === line.sizeLabel)
            : undefined) ??
          product.variants[0];
        const linePricing = resolveAuthoritativeLinePricing({
          product,
          variant,
          requestedSizeLabel: line.sizeLabel,
          requestedVariantSku: line.variantSku,
        });
        const baseSellingPaise = linePricing.unitSellingPaise;
        const unitPaise =
          line.customWeightGrams && product.isCustomizable
            ? Math.max(baseSellingPaise, calculateWeightBasedPricePaise(line.customWeightGrams))
            : baseSellingPaise;
        sellingPaise += unitPaise * line.quantity;
        itemCount += line.quantity;
      }
      subtotalPaise = sellingPaise;
    } else if ((auth?.userId || guestToken) && typeof prisma.cart?.findUnique === 'function') {
      const cart = await prisma.cart.findUnique({
        where: auth?.userId ? { userId: auth.userId } : { guestToken: guestToken! },
        include: {
          items: {
            where: { savedForLater: false, deletedAt: null },
            include: {
              product: {
                select: {
                  name: true,
                  sellingPricePaise: true,
                  mrpPaise: true,
                  isAutoPriced: true,
                  priceOverridePaise: true,
                  isCustomizable: true,
                  deletedAt: true,
                  publishStatus: true,
                  category: { select: { slug: true } },
                },
              },
              variant: { select: { sku: true, sizeLabel: true, sellingPricePaise: true, priceDeltaPaise: true } },
            },
          },
        },
      });
      if (cart && cart.items.length > 0) {
        let sellingPaise = 0;
        for (const ci of cart.items) {
          if (ci.product.deletedAt || ci.product.publishStatus !== 'PUBLISHED') continue;
          const linePricing = resolveAuthoritativeLinePricing({
            product: ci.product,
            variant: ci.variant,
          });
          const baseSellingPaise = linePricing.unitSellingPaise;
          const unitPaise =
            ci.customWeightGrams && ci.product.isCustomizable
              ? Math.max(baseSellingPaise, calculateWeightBasedPricePaise(ci.customWeightGrams))
              : baseSellingPaise;
          sellingPaise += unitPaise * ci.quantity;
        }
        subtotalPaise = sellingPaise;
      } else if (typeof body.subtotalInr === 'number') {
        subtotalPaise = Math.round(body.subtotalInr * 100);
      }
    } else if (typeof body.subtotalInr === 'number') {
      subtotalPaise = Math.round(body.subtotalInr * 100);
    }
    let validatedCoupon: Awaited<ReturnType<typeof validateAndComputeCoupon>>;
    try {
      validatedCoupon = await validateAndComputeCoupon({
        prisma,
        code: body.code,
        subtotalAfterBulkPaise: subtotalPaise,
        userId: auth?.userId ?? null,
      });
    } catch (err) {
      if (
        err instanceof AppError &&
        ['COUPON_NOT_FOUND', 'COUPON_EXPIRED', 'COUPON_LIMIT_REACHED', 'COUPON_FIRST_ORDER_ONLY'].includes(
          err.code
        )
      ) {
        throw new AppError(
          'Discount code is invalid or unavailable.',
          400,
          'INVALID_COUPON'
        );
      }
      throw err;
    }

    const { coupon, couponDiscountPaise } = validatedCoupon;
    const finalSubtotalPaise = Math.max(0, subtotalPaise - couponDiscountPaise);
    const deliveryConfig = await getStoreDeliveryConfig(prisma);
    const effectiveItemCount = body.items && body.items.length > 0 ? body.items.length : (finalSubtotalPaise > 0 ? 1 : 0);
    const deliveryFeePaise = calculateDeliveryFeePaise(
      finalSubtotalPaise,
      effectiveItemCount,
      deliveryConfig
    );

    return {
      valid: true,
      code: coupon.code,
      title: coupon.title,
      discountInr: Math.round(couponDiscountPaise / 100),
      finalSubtotalInr: Math.round(finalSubtotalPaise / 100),
      deliveryFeeInr: Math.round(deliveryFeePaise / 100),
      totalInr: Math.round((finalSubtotalPaise + deliveryFeePaise) / 100),
    };
  });

  app.get('/api/v1/orders', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const orders = await prisma.order.findMany({
      where: { userId: auth.userId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        returnRequests: { orderBy: { createdAt: 'desc' } },
      },
    });
    return { items: orders.map(serializeOrder) };
  });

  app.get('/api/v1/orders/track/:orderNumber', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'orders_track',
      max: 30,
      windowMs: 60 * 1000,
    });
    const { orderNumber } = z.object({ orderNumber: z.string().min(3) }).parse(request.params);
    const { phone } = z.object({ phone: z.string().optional() }).parse(request.query);
    const normalized = orderNumber.startsWith('#') ? orderNumber : `#${orderNumber}`;

    const auth = getOptionalAuthUser(request, jwtSecret);

    const order = await prisma.order.findFirst({
      where: {
        deletedAt: null,
        OR: [{ orderNumber: normalized }, { orderNumber }],
      },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const snap = order.shippingAddressSnapshot as { phone?: string };
    const phoneDigits = (phone ?? '').replace(/\D/g, '');
    const orderPhoneDigits = (snap.phone ?? '').replace(/\D/g, '');
    const phoneMatches =
      phoneDigits.length >= 4 && orderPhoneDigits.endsWith(phoneDigits);
    const ownerMatches = auth && (auth.userId === order.userId || auth.role !== 'CUSTOMER');

    if (!ownerMatches && !phoneMatches) {
      if (auth) {
        await recordTamperAttempt({
          prisma,
          userId: auth.userId,
          ipAddress: request.ip,
          endpoint: `/api/v1/orders/track/${orderNumber}`,
          reason: 'IDOR attempt to access another customer order.',
        });
      }
      throw new AppError(
        'Provide matching phone digits or sign in to view order details',
        403,
        'FORBIDDEN'
      );
    }

    return { order: serializeOrder(order) };
  });

  app.post('/api/v1/orders', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'orders_create',
      max: 20,
      windowMs: 10 * 60 * 1000,
    });
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    await rejectTamperedPayloadFields({
      prisma,
      userId: auth.userId,
      ipAddress: request.ip,
      endpoint: '/api/v1/orders',
      body: request.body,
      forbiddenFields: [
        'totalAmountPaise',
        'subtotalMrpPaise',
        'discountPaise',
        'deliveryFeePaise',
        'unitPricePaise',
        'userId',
      ],
    });

    const body = placeOrderSchema.parse(request.body);

    const [savedAddress, dbCart] = await Promise.all([
      body.addressId
        ? prisma.address.findFirst({
            where: { id: body.addressId, deletedAt: null },
          })
        : Promise.resolve(null),
      prisma.cart.findUnique({
        where: { userId: auth.userId },
        include: {
          items: {
            where: { savedForLater: false, deletedAt: null },
            include: { variant: { select: { sku: true, sizeLabel: true } } },
          },
        },
      }),
    ]);

    let addressSnapshot: Record<string, unknown> | null = null;
    if (body.addressId) {
      if (!savedAddress) {
        throw new AppError('Selected shipping address not found', 404, 'ADDRESS_NOT_FOUND');
      }
      if (savedAddress.userId !== auth.userId) {
        await recordTamperAttempt({
          prisma,
          userId: auth.userId,
          ipAddress: request.ip,
          endpoint: '/api/v1/orders',
          reason: 'IDOR attempt to inspect/use another user addressId during checkout.',
        });
      }
      addressSnapshot = {
        id: savedAddress.id,
        label: savedAddress.label,
        fullName: savedAddress.fullName,
        phone: savedAddress.phone,
        street: savedAddress.street,
        landmark: savedAddress.landmark,
        city: savedAddress.city,
        state: savedAddress.state,
        pinCode: savedAddress.pinCode,
      };
    } else if (body.shippingAddress) {
      addressSnapshot = body.shippingAddress;
    }

    if (!addressSnapshot) {
      throw new AppError(
        'Delivery address is required to place an order. You can add one now or select a saved address.',
        400,
        'ADDRESS_REQUIRED'
      );
    }

    let requestedLines = body.items ?? [];
    if (requestedLines.length === 0) {
      if (!dbCart || dbCart.items.length === 0) {
        throw new AppError('Cannot place order with an empty cart', 400, 'EMPTY_CART');
      }
      requestedLines = dbCart.items.map((ci) => ({
        productId: ci.productId,
        variantSku: ci.variant?.sku,
        sizeLabel: ci.variant?.sizeLabel,
        quantity: ci.quantity,
        customWeightGrams: ci.customWeightGrams ?? undefined,
        customNote: ci.customNote ?? undefined,
      }));
    }

    const uniqueProductIds = Array.from(new Set(requestedLines.map((l) => l.productId)));
    const products = await prisma.product.findMany({
      where: {
        id: { in: uniqueProductIds },
        publishStatus: 'PUBLISHED',
        deletedAt: null,
      },
      include: {
        category: { select: { slug: true } },
        variants: { where: { deletedAt: null } },
        images: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' }, take: 4 },
        makerworldRef: {
          select: {
            makerworldModelId: true,
            makerworldUrl: true,
            selectedProfileId: true,
          },
        },
      },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    let subtotalMrpPaise = 0;
    let subtotalSellingPaise = 0;

    const orderItemsCreate: Array<{
      productId: string;
      variantId: string | null;
      productNameSnapshot: string;
      imageUrlSnapshot: string | null;
      sizeSnapshot: string;
      colorSnapshot: string;
      materialSnapshot: string;
      customWeightGrams: number | null;
      customNote: string | null;
      quantity: number;
      unitMrpPaise: number;
      unitPricePaise: number;
      makerworldModelIdSnapshot: string | null;
      makerworldUrlSnapshot: string | null;
      makerworldProfileIdSnapshot: string | null;
      printFileNameSnapshot: string | null;
      printFileUrlSnapshot: string | null;
    }> = [];

    for (const line of requestedLines) {
      const product = productById.get(line.productId);
      if (!product) {
        throw new AppError(
          `Product ${line.productId} is unavailable for checkout`,
          400,
          'PRODUCT_UNAVAILABLE'
        );
      }
      if (product.isAvailable === false) {
        throw new AppError(
          `"${product.name}" is currently not available`,
          400,
          'PRODUCT_OUT_OF_STOCK'
        );
      }

      const productWithPolicy = product as typeof product & {
        category?: { slug?: string | null } | null;
        isAutoPriced?: boolean;
        priceOverridePaise?: number | null;
      };
      const policyKind = resolvePricingPolicyKind(
        productWithPolicy.category?.slug ?? null,
        productWithPolicy.name
      );
      const manualOverride = hasAdminManualPriceOverride(productWithPolicy);
      const requestedTier =
        !manualOverride && policyKind === 'size_tiers'
          ? matchSizeVariantTier(line.sizeLabel, line.variantSku)
          : null;

      const variant =
        !manualOverride && (policyKind === 'lamp' || policyKind === 'helmet')
          ? null
          : (line.variantSku
              ? product.variants.find((v) => v.sku === line.variantSku)
              : undefined) ??
            (requestedTier
              ? product.variants.find((v) => v.sizeLabel === requestedTier.sizeLabel)
              : undefined) ??
            product.variants.find(
              (v) =>
                (!line.sizeLabel || v.sizeLabel === line.sizeLabel) &&
                (!line.colorName || v.colorName === line.colorName)
            ) ??
            product.variants[0] ??
            null;

      if (
        (variant && !variant.inStock) ||
        (!variant &&
          policyKind !== 'lamp' &&
          policyKind !== 'helmet' &&
          product.variants.length > 0 &&
          product.variants.every((v) => !v.inStock))
      ) {
        throw new AppError(
          `"${product.name}" is currently not available in stock`,
          400,
          'PRODUCT_OUT_OF_STOCK'
        );
      }

      const customWeightG = line.customWeightGrams ?? null;
      if (customWeightG !== null && !product.isCustomizable) {
        throw new AppError(
          `Custom weight option is not supported on "${product.name}"`,
          400,
          'INVALID_PRINT_OPTION'
        );
      }
      const authoritativeLine = resolveAuthoritativeLinePricing({
        product: productWithPolicy,
        variant,
        requestedSizeLabel: line.sizeLabel,
        requestedVariantSku: line.variantSku,
      });
      const baseSellingPaise = authoritativeLine.unitSellingPaise;
      const unitPricePaise = customWeightG
        ? Math.max(baseSellingPaise, calculateWeightBasedPricePaise(customWeightG))
        : baseSellingPaise;
      const unitMrpPaise = Math.max(unitPricePaise, authoritativeLine.unitMrpPaise);

      subtotalSellingPaise += unitPricePaise * line.quantity;
      subtotalMrpPaise += unitMrpPaise * line.quantity;

      const primaryImg =
        product.images.find((i) => i.cacheStatus === 'CACHED' && i.cdnUrl) ??
        product.images[0];

      orderItemsCreate.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productNameSnapshot: product.name,
        imageUrlSnapshot: primaryImg?.cdnUrl ?? primaryImg?.sourceUrl ?? null,
        sizeSnapshot: customWeightG
          ? `${customWeightG}g (Custom)`
          : authoritativeLine.resolvedSizeLabel,
        colorSnapshot: variant?.colorName ?? line.colorName ?? 'Obsidian Black',
        materialSnapshot: variant?.material ?? product.baseMaterial,
        customWeightGrams: customWeightG,
        customNote: line.customNote ?? null,
        quantity: line.quantity,
        unitMrpPaise,
        unitPricePaise,
        makerworldModelIdSnapshot: product.makerworldRef?.makerworldModelId ?? null,
        makerworldUrlSnapshot: product.makerworldRef?.makerworldUrl ?? null,
        makerworldProfileIdSnapshot:
          variant?.sourceProfileId ?? product.makerworldRef?.selectedProfileId ?? null,
        printFileNameSnapshot: product.printFileName ?? null,
        printFileUrlSnapshot: product.printFileUrl ?? null,
      });
    }

    const afterBulkPaise = subtotalSellingPaise;

    let appliedCouponCode: string | null = null;
    let couponDiscountPaise = 0;
    let couponIdToIncrement: string | null = null;
    if (body.couponCode?.trim()) {
      const validated = await validateAndComputeCoupon({
        prisma,
        code: body.couponCode,
        subtotalAfterBulkPaise: afterBulkPaise,
        userId: auth.userId,
      });
      appliedCouponCode = validated.coupon.code;
      couponDiscountPaise = validated.couponDiscountPaise;
      couponIdToIncrement = validated.coupon.id;
    }

    const netMerchandisePaise = Math.max(0, afterBulkPaise - couponDiscountPaise);
    const deliveryConfig = await getStoreDeliveryConfig(prisma);
    const deliveryFeePaise = calculateDeliveryFeePaise(
      netMerchandisePaise,
      orderItemsCreate.length,
      deliveryConfig
    );
    const totalAmountPaise = netMerchandisePaise + deliveryFeePaise;
    const discountPaise = couponDiscountPaise;

    const orderCreateOp = prisma.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        userId: auth.userId,
        status: 'ORDER_PLACED',
        paymentStatus: 'PENDING',
        paymentMethod: body.paymentMethod,
        subtotalMrpPaise,
        discountPaise,
        couponCode: appliedCouponCode,
        couponDiscountPaise,
        deliveryFeePaise,
        totalAmountPaise,
        isGift: body.isGift ?? false,
        giftMessage: body.giftMessage?.trim() || null,
        gstin: body.gstin?.trim().toUpperCase() || null,
        shippingAddressSnapshot: addressSnapshot as object,
        estimatedDeliveryDate: formatEstimatedDelivery(),
        items: { create: orderItemsCreate },
        payments: {
          create: {
            provider: body.paymentMethod === 'COD' ? 'cod' : 'razorpay',
            amountPaise: totalAmountPaise,
            currency: 'INR',
            status: 'PENDING',
          },
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: 'ORDER_PLACED',
            changedByUserId: auth.userId,
            note: `Order placed via ${body.paymentMethod}${appliedCouponCode ? ` (Coupon ${appliedCouponCode})` : ''}.`,
          },
        },
      },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        returnRequests: { orderBy: { createdAt: 'desc' } },
      },
    });

    const shouldClearCartNow = Boolean(dbCart) && !body.deferCartClear;
    const txOps: Array<any> = [orderCreateOp];
    if (shouldClearCartNow) {
      txOps.push(
        prisma.cartItem.updateMany({
          where: { cartId: dbCart!.id, savedForLater: false, deletedAt: null },
          data: { deletedAt: new Date() },
        })
      );
    }
    if (couponIdToIncrement) {
      txOps.push(
        prisma.coupon.update({
          where: { id: couponIdToIncrement },
          data: { usedCount: { increment: 1 } },
        })
      );
    }
    if (body.paymentMethod === 'COD') {
      const earnedPts = calculateRewardPointsEarned(totalAmountPaise);
      if (earnedPts > 0) {
        txOps.push(
          prisma.user.update({
            where: { id: auth.userId },
            data: { rewardPoints: { increment: earnedPts } },
          })
        );
      }
    }
    const [order] =
      txOps.length > 1 ? await prisma.$transaction(txOps) : [await orderCreateOp];

    const postOrderTasks: Promise<unknown>[] = [
      dispatchUserNotification({
        prisma,
        userId: auth.userId,
        title: `Order ${order.orderNumber} ${body.paymentMethod === 'COD' ? 'Confirmed' : 'Created'}`,
        body: `We've received your order (₹${Math.round(order.totalAmountPaise / 100)}). Print queue preparation starts soon!`,
        type: 'ORDER_UPDATE',
        linkUrl: `/track-order`,
        gateway: effectiveGateway,
        sendSms: body.paymentMethod === 'COD',
        sendEmail: body.paymentMethod === 'COD',
      }).catch(() => {}),
      notifyStudioAdmins({
        prisma,
        title: `New Order ${order.orderNumber} (₹${Math.round(order.totalAmountPaise / 100)})`,
        body: `Customer ${addressSnapshot.fullName} • ${body.paymentMethod} • ${orderItemsCreate.length} item(s).`,
        type: 'NEW_ORDER',
        linkUrl: '/',
        gateway: effectiveGateway,
      }).catch(() => {}),
    ];

    if (body.referralCode) {
      const normalizedRef = body.referralCode
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '-')
        .replace(/-+/g, '-');
      postOrderTasks.push(
        (async () => {
          const partner = await prisma.partnerLink?.findFirst?.({
            where: { code: normalizedRef, isActive: true },
          });
          if (partner) {
            const commissionPaise = Math.round(
              (order.totalAmountPaise * Number(partner.commissionPercent)) / 100
            );
            await prisma.$transaction([
              prisma.partnerConversion.create({
                data: {
                  partnerLinkId: partner.id,
                  orderId: order.id,
                  orderNumber: order.orderNumber,
                  orderAmountPaise: order.totalAmountPaise,
                  commissionPaise,
                  status: 'APPROVED',
                  note: 'Attributed via checkout referral code',
                },
              }),
              prisma.partnerLink.update({
                where: { id: partner.id },
                data: {
                  conversionsCount: { increment: 1 },
                  totalSalesPaise: { increment: order.totalAmountPaise },
                  totalCommissionPaise: { increment: commissionPaise },
                },
              }),
            ]);
          }
        })().catch(() => {
          // Referral attribution must never block customer order completion
        })
      );
    }

    await Promise.all(postOrderTasks);

    return reply.status(201).send({ order: serializeOrder(order) });
  });

  app.post('/api/v1/orders/:orderNumber/payment/razorpay/order', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'payment_init',
      max: 20,
      windowMs: 10 * 60 * 1000,
    });
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { orderNumber } = z.object({ orderNumber: z.string().min(3) }).parse(request.params);

    const order = await prisma.order.findFirst({
      where: buildOrderLookupWhere(orderNumber),
      include: {
        payments: true,
        user: { select: { fullName: true, email: true, phone: true } },
      },
    });
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    if (order.userId !== auth.userId) {
      await recordTamperAttempt({
        prisma,
        userId: auth.userId,
        ipAddress: request.ip,
        endpoint: `/api/v1/orders/${orderNumber}/payment/razorpay/order`,
        reason: 'IDOR attempt to initiate Razorpay payment on another customer order.',
      });
    }
    if (order.status === 'CANCELLED') {
      throw new AppError('Cannot pay for a cancelled order.', 400, 'ORDER_CANCELLED');
    }
    if (order.paymentStatus === 'PAID') {
      throw new AppError('This order is already paid.', 400, 'ORDER_ALREADY_PAID');
    }

    const rzpConfigured = isRazorpayConfigured(razorpay);
    const existingPayment = order.payments[0];
    let razorpayOrderId = existingPayment?.providerOrderId ?? null;

    if (rzpConfigured) {
      if (!razorpayOrderId || razorpayOrderId.startsWith('order_sandbox_')) {
        const createdRzpOrder = await createRazorpayOrder(razorpay!, {
          amountPaise: order.totalAmountPaise,
          currency: 'INR',
          receipt: order.orderNumber.replace('#', ''),
          notes: {
            printoraOrderId: order.id,
            orderNumber: order.orderNumber,
          },
        });
        razorpayOrderId = createdRzpOrder.id;
      }
    } else if (!razorpayOrderId) {
      razorpayOrderId = `order_sandbox_${crypto.randomBytes(6).toString('hex')}`;
    }

    if (existingPayment) {
      await prisma.payment.update({
        where: { id: existingPayment.id },
        data: {
          provider: 'razorpay',
          providerOrderId: razorpayOrderId,
        },
      });
    }

    return {
      mode: getRazorpayMode(razorpay),
      keyId: rzpConfigured ? razorpay!.keyId!.trim() : null,
      razorpayOrderId,
      amountPaise: order.totalAmountPaise,
      currency: 'INR',
      orderId: order.id,
      orderNumber: order.orderNumber,
      prefill: {
        name: order.user.fullName,
        email: order.user.email ?? undefined,
        contact: order.user.phone ?? undefined,
      },
    };
  });

  app.post('/api/v1/orders/:orderNumber/payment/confirm', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'payment_confirm',
      max: 15,
      windowMs: 10 * 60 * 1000,
    });
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { orderNumber } = z.object({ orderNumber: z.string().min(3) }).parse(request.params);
    const body = confirmPaymentSchema.parse(request.body);

    const order = await prisma.order.findFirst({
      where: buildOrderLookupWhere(orderNumber),
      include: { payments: true },
    });
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    if (order.userId !== auth.userId) {
      await recordTamperAttempt({
        prisma,
        userId: auth.userId,
        ipAddress: request.ip,
        endpoint: `/api/v1/orders/${orderNumber}/payment/confirm`,
        reason: 'IDOR attempt to confirm payment on another customer order.',
      });
    }
    if (order.paymentMethod === 'COD') {
      throw new AppError(
        'Cash on Delivery orders cannot be marked paid from checkout.',
        400,
        'COD_CONFIRM_FORBIDDEN'
      );
    }
    if (order.status === 'CANCELLED') {
      throw new AppError('Cannot confirm payment for a cancelled order.', 400, 'ORDER_CANCELLED');
    }

    if (body.providerPaymentId && typeof prisma.payment?.findFirst === 'function') {
      const replayed = await prisma.payment.findFirst({
        where: {
          providerPaymentId: body.providerPaymentId,
          orderId: { not: order.id },
        },
        select: { id: true },
      });
      if (replayed && !order.payments.some((p) => p.id === replayed.id)) {
        throw new AppError(
          'This payment transaction has already been applied to another order.',
          400,
          'PAYMENT_REPLAY_DETECTED'
        );
      }
    }

    const rzpConfigured = isRazorpayConfigured(razorpay);
    const expectedRzpOrderId = order.payments[0]?.providerOrderId;
    if (rzpConfigured && body.provider === 'razorpay') {
      if (!body.providerOrderId || !body.providerPaymentId || !body.signature) {
        throw new AppError(
          'Missing Razorpay payment signature fields (razorpay_order_id, razorpay_payment_id, razorpay_signature).',
          400,
          'RAZORPAY_SIGNATURE_REQUIRED'
        );
      }
      if (expectedRzpOrderId && expectedRzpOrderId !== body.providerOrderId) {
        throw new AppError(
          'Razorpay order ID does not match this order.',
          400,
          'RAZORPAY_ORDER_MISMATCH'
        );
      }
      const valid = verifyRazorpayPaymentSignature({
        keySecret: razorpay!.keySecret!.trim(),
        razorpayOrderId: body.providerOrderId,
        razorpayPaymentId: body.providerPaymentId,
        razorpaySignature: body.signature,
      });
      if (!valid) {
        throw new AppError(
          'Invalid or tampered Razorpay payment signature.',
          400,
          'INVALID_PAYMENT_SIGNATURE'
        );
      }

      const gatewayPayment = await fetchRazorpayPayment(razorpay!, body.providerPaymentId);
      if (
        (gatewayPayment.status !== 'captured' && gatewayPayment.status !== 'authorized') ||
        gatewayPayment.currency !== 'INR' ||
        gatewayPayment.amount !== order.totalAmountPaise ||
        (gatewayPayment.order_id && gatewayPayment.order_id !== body.providerOrderId)
      ) {
        throw new AppError(
          'Gateway payment amount, currency, or status verification failed.',
          400,
          'PAYMENT_VERIFICATION_FAILED'
        );
      }
    } else if (body.providerOrderId && body.providerPaymentId && body.signature) {
      if (prodRuntime && isInsecureDevSecret(paymentWebhookSecret)) {
        throw new AppError('Payment verification secret not configured.', 503, 'PAYMENT_CONFIG_ERROR');
      }
      const expected = crypto
        .createHmac('sha256', paymentWebhookSecret)
        .update(`${body.providerOrderId}|${body.providerPaymentId}`)
        .digest('hex');
      if (
        expected.length !== body.signature.length ||
        !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(body.signature))
      ) {
        throw new AppError(
          'Invalid or tampered payment confirmation signature.',
          400,
          'INVALID_PAYMENT_SIGNATURE'
        );
      }
    } else {
      throw new AppError(
        'Verified payment signature is required to confirm payment.',
        400,
        'PAYMENT_VERIFICATION_REQUIRED'
      );
    }

    const orderUpdateOp = prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: 'PAID' },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
    const clearCartOp = prisma.cartItem.updateMany({
      where: {
        cart: { userId: auth.userId },
        savedForLater: false,
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });

    const earnedRewardPts = calculateRewardPointsEarned(order.totalAmountPaise);
    const rewardOp =
      order.paymentStatus !== 'PAID' && earnedRewardPts > 0
        ? [
            prisma.user.update({
              where: { id: auth.userId },
              data: { rewardPoints: { increment: earnedRewardPts } },
            }),
          ]
        : [];

    const updated = order.payments[0]
      ? (
          await prisma.$transaction([
            orderUpdateOp,
            prisma.payment.update({
              where: { id: order.payments[0].id },
              data: {
                provider: body.provider,
                providerOrderId: body.providerOrderId ?? order.payments[0].providerOrderId,
                providerPaymentId:
                  body.providerPaymentId ?? `pay_${crypto.randomBytes(6).toString('hex')}`,
                status: 'PAID',
              },
            }),
            clearCartOp,
            ...rewardOp,
          ])
        )[0]
      : (await prisma.$transaction([orderUpdateOp, clearCartOp, ...rewardOp]))[0];

    await Promise.allSettled([
      dispatchUserNotification({
        prisma,
        userId: order.userId,
        title: `Payment Received for ${order.orderNumber}`,
        body: `₹${Math.round(order.totalAmountPaise / 100)} paid via ${body.provider.toUpperCase()}. Your 3D print is entering production!`,
        type: 'PAYMENT_PAID',
        linkUrl: '/track-order',
        gateway: effectiveGateway,
        sendSms: true,
        sendEmail: true,
      }),
      notifyStudioAdmins({
        prisma,
        title: `Payment Confirmed: ${order.orderNumber}`,
        body: `₹${Math.round(order.totalAmountPaise / 100)} received via ${body.provider.toUpperCase()} (${body.providerPaymentId ?? 'verified'}).`,
        type: 'PAYMENT_PAID',
        linkUrl: '/',
        gateway: effectiveGateway,
      }),
    ]);

    return { order: serializeOrder(updated) };
  });

  // Standard Razorpay Checkout compatibility routes (/api/create-order & /api/verify-payment)
  app.post('/api/create-order', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'razorpay_create_order',
      max: 20,
      windowMs: 10 * 60 * 1000,
    });
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const body = z
      .object({
        amount: z.coerce.number().int().min(100, 'Minimum amount is 100 paise'),
        currency: z.string().trim().min(3).max(8).default('INR'),
        receipt: z.string().trim().max(40).optional(),
        orderNumber: z.string().trim().min(3).optional(),
      })
      .parse(request.body ?? {});

    let effectiveAmountPaise = body.amount;
    if (body.orderNumber) {
      const order = await prisma.order.findFirst({
        where: buildOrderLookupWhere(body.orderNumber),
        include: { payments: true },
      });
      if (!order) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }
      if (order.userId !== auth.userId) {
        throw new AppError('Forbidden order access', 403, 'FORBIDDEN');
      }
      effectiveAmountPaise = order.totalAmountPaise;
    }

    const rzpOrder = await createRazorpayOrder(razorpay ?? {}, {
      amountPaise: effectiveAmountPaise,
      currency: body.currency.toUpperCase(),
      receipt: body.receipt || `rcpt_${Date.now()}`,
    });

    return {
      order_id: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
    };
  });

  app.post('/api/verify-payment', async (request, reply) => {
    await enforceRateLimit(request, reply, redis, {
      namespace: 'razorpay_verify_payment',
      max: 20,
      windowMs: 10 * 60 * 1000,
    });
    const body = z
      .object({
        razorpay_order_id: z.string().trim().min(1),
        razorpay_payment_id: z.string().trim().min(1),
        razorpay_signature: z.string().trim().min(1),
      })
      .parse(request.body ?? {});

    if (!isRazorpayConfigured(razorpay)) {
      throw new AppError(
        'Razorpay API credentials are not configured on this server.',
        500,
        'RAZORPAY_NOT_CONFIGURED'
      );
    }

    const valid = verifyRazorpayPaymentSignature({
      keySecret: razorpay!.keySecret!.trim(),
      razorpayOrderId: body.razorpay_order_id,
      razorpayPaymentId: body.razorpay_payment_id,
      razorpaySignature: body.razorpay_signature,
    });
    if (!valid) {
      throw new AppError(
        'Invalid payment signature.',
        400,
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    if (typeof prisma.payment?.findFirst === 'function') {
      const paymentRow = await prisma.payment.findFirst({
        where: { providerOrderId: body.razorpay_order_id },
        include: { order: true },
      });
      if (paymentRow?.order) {
        const replayed = await prisma.payment.findFirst({
          where: {
            providerPaymentId: body.razorpay_payment_id,
            orderId: { not: paymentRow.order.id },
          },
          select: { id: true },
        });
        if (replayed && replayed.id !== paymentRow.id) {
          throw new AppError(
            'This payment transaction has already been used.',
            400,
            'PAYMENT_REPLAY_DETECTED'
          );
        }

        const gatewayPayment = await fetchRazorpayPayment(razorpay!, body.razorpay_payment_id);
        if (
          (gatewayPayment.status !== 'captured' && gatewayPayment.status !== 'authorized') ||
          gatewayPayment.currency !== 'INR' ||
          gatewayPayment.amount !== paymentRow.order.totalAmountPaise ||
          (gatewayPayment.order_id && gatewayPayment.order_id !== body.razorpay_order_id)
        ) {
          throw new AppError(
            'Payment amount or status verification failed.',
            400,
            'PAYMENT_VERIFICATION_FAILED'
          );
        }

        await prisma.$transaction([
          prisma.payment.update({
            where: { id: paymentRow.id },
            data: {
              provider: 'razorpay',
              providerOrderId: body.razorpay_order_id,
              providerPaymentId: body.razorpay_payment_id,
              status: 'PAID',
            },
          }),
          prisma.order.update({
            where: { id: paymentRow.order.id },
            data: { paymentStatus: 'PAID' },
          }),
        ]);
      }
    }

    return {
      verified: true,
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
    };
  });

  // Official Razorpay Webhook (`payment.captured`, `order.paid`, `payment.failed`, `refund.processed`)
  await app.register(async (webhookScope) => {
    webhookScope.addContentTypeParser(
      'application/json',
      { parseAs: 'string' },
      (_req, rawStr, done) => {
        try {
          const raw = typeof rawStr === 'string' ? rawStr : String(rawStr ?? '');
          const parsed = raw ? (JSON.parse(raw) as unknown) : {};
          done(null, { raw, parsed });
        } catch (err) {
          done(err as Error, undefined);
        }
      }
    );

    webhookScope.post('/api/v1/payments/razorpay/webhook', async (request) => {
      const sig = request.headers['x-razorpay-signature'];
      const envelope = (request.body ?? { raw: '', parsed: {} }) as {
        raw: string;
        parsed: Record<string, unknown>;
      };
      const secret = getEffectiveRazorpayWebhookSecret(razorpay);
      if (!secret || (prodRuntime && isInsecureDevSecret(secret))) {
        throw new AppError('Webhook verification is not safely configured', 503, 'WEBHOOK_NOT_CONFIGURED');
      }

      if (
        typeof sig !== 'string' ||
        !verifyRazorpayWebhookSignature({
          webhookSecret: secret,
          rawBody: envelope.raw,
          signature: sig,
        })
      ) {
        throw new AppError('Invalid Razorpay webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
      }

      const event = String(envelope.parsed?.event ?? '');
      const payloadObj = (envelope.parsed?.payload ?? {}) as Record<string, unknown>;
      const paymentEntity = ((payloadObj.payment as Record<string, unknown> | undefined)?.entity ??
        {}) as Record<string, unknown>;
      const orderEntity = ((payloadObj.order as Record<string, unknown> | undefined)?.entity ??
        {}) as Record<string, unknown>;

      const razorpayOrderId =
        (typeof paymentEntity.order_id === 'string' && paymentEntity.order_id) ||
        (typeof orderEntity.id === 'string' && orderEntity.id) ||
        undefined;
      const razorpayPaymentId =
        typeof paymentEntity.id === 'string' ? paymentEntity.id : undefined;

      if (!razorpayOrderId && !razorpayPaymentId) {
        return { received: true, ignored: true };
      }

      const paymentRow = await prisma.payment.findFirst({
        where: {
          OR: [
            ...(razorpayOrderId ? [{ providerOrderId: razorpayOrderId }] : []),
            ...(razorpayPaymentId ? [{ providerPaymentId: razorpayPaymentId }] : []),
          ],
        },
        include: { order: true },
      });
      if (!paymentRow || !paymentRow.order) {
        return { received: true, matched: false };
      }

      let nextStatus: 'PAID' | 'FAILED' | 'REFUNDED' | null = null;
      if (event === 'payment.captured' || event === 'order.paid') nextStatus = 'PAID';
      else if (event === 'payment.failed') nextStatus = 'FAILED';
      else if (event === 'refund.created' || event === 'refund.processed') nextStatus = 'REFUNDED';

      if (!nextStatus) {
        return { received: true, event };
      }

      if (razorpayPaymentId && typeof prisma.payment?.findFirst === 'function') {
        const replayed = await prisma.payment.findFirst({
          where: {
            providerPaymentId: razorpayPaymentId,
            orderId: { not: paymentRow.order.id },
          },
          select: { id: true },
        });
        if (replayed && replayed.id !== paymentRow.id) {
          throw new AppError('Replayed payment transaction detected', 400, 'PAYMENT_REPLAY_DETECTED');
        }
      }

      if (
        nextStatus === 'PAID' &&
        typeof paymentEntity.amount === 'number' &&
        typeof paymentRow.order.totalAmountPaise === 'number' &&
        Number(paymentEntity.amount) !== paymentRow.order.totalAmountPaise
      ) {
        throw new AppError('Payment amount does not match order total', 400, 'PAYMENT_AMOUNT_MISMATCH');
      }

      await prisma.$transaction([
        prisma.payment.update({
          where: { id: paymentRow.id },
          data: {
            provider: 'razorpay',
            ...(razorpayOrderId ? { providerOrderId: razorpayOrderId } : {}),
            ...(razorpayPaymentId ? { providerPaymentId: razorpayPaymentId } : {}),
            status: nextStatus,
            rawWebhookPayload: envelope.parsed as object,
          },
        }),
        prisma.order.update({
          where: { id: paymentRow.order.id },
          data: { paymentStatus: nextStatus },
        }),
        ...(nextStatus === 'PAID'
          ? [
              prisma.cartItem.updateMany({
                where: {
                  cart: { userId: paymentRow.order.userId },
                  savedForLater: false,
                  deletedAt: null,
                },
                data: { deletedAt: new Date() },
              }),
            ]
          : []),
      ]);

      if (nextStatus === 'PAID') {
        await dispatchUserNotification({
          prisma,
          userId: paymentRow.order.userId,
          title: `Payment Received for ${paymentRow.order.orderNumber}`,
          body: 'Your Razorpay payment was captured and your 3D print is entering production.',
          type: 'PAYMENT_PAID',
          linkUrl: '/track-order',
          gateway: effectiveGateway,
          sendSms: true,
          sendEmail: true,
        });
      } else if (nextStatus === 'FAILED') {
        await dispatchUserNotification({
          prisma,
          userId: paymentRow.order.userId,
          title: `Payment Failed for ${paymentRow.order.orderNumber}`,
          body: 'Your Razorpay payment did not go through. Please retry payment from your account.',
          type: 'PAYMENT_FAILED',
          linkUrl: '/account',
          gateway: effectiveGateway,
          sendEmail: true,
        });
      }

      return {
        received: true,
        event,
        orderNumber: paymentRow.order.orderNumber,
        paymentStatus: nextStatus,
      };
    });
  });

  app.post('/api/v1/payments/webhook', async (request) => {
    if (prodRuntime && isInsecureDevSecret(paymentWebhookSecret)) {
      throw new AppError('Payment webhook secret is not safely configured', 503, 'WEBHOOK_NOT_CONFIGURED');
    }
    const sig = request.headers['x-webhook-signature'];
    const rawStr = JSON.stringify(request.body ?? {});
    const expected = crypto
      .createHmac('sha256', paymentWebhookSecret)
      .update(rawStr)
      .digest('hex');

    if (
      typeof sig !== 'string' ||
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ) {
      throw new AppError('Invalid webhook signature', 401, 'INVALID_WEBHOOK_SIGNATURE');
    }

    const webhookSchema = z.object({
      orderNumber: z.string().min(3),
      providerPaymentId: z.string().min(2),
      status: z.enum(['PAID', 'FAILED', 'REFUNDED']),
    });
    const payload = webhookSchema.parse(request.body);
    const normalized = payload.orderNumber.startsWith('#')
      ? payload.orderNumber
      : `#${payload.orderNumber}`;

    const order = await prisma.order.findFirst({
      where: { deletedAt: null, OR: [{ orderNumber: normalized }, { orderNumber: payload.orderNumber }] },
      include: { payments: true },
    });
    if (!order) {
      throw new AppError('Order not found for webhook', 404, 'ORDER_NOT_FOUND');
    }

    if (typeof prisma.payment?.findFirst === 'function') {
      const replayed = await prisma.payment.findFirst({
        where: {
          providerPaymentId: payload.providerPaymentId,
          orderId: { not: order.id },
        },
        select: { id: true },
      });
      if (replayed && !order.payments.some((p) => p.id === replayed.id)) {
        throw new AppError('Replayed payment transaction detected', 400, 'PAYMENT_REPLAY_DETECTED');
      }
    }

    await prisma.$transaction(async (tx) => {
      if (order.payments[0]) {
        await tx.payment.update({
          where: { id: order.payments[0].id },
          data: {
            providerPaymentId: payload.providerPaymentId,
            status: payload.status,
            rawWebhookPayload: payload as unknown as object,
          },
        });
      }
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: payload.status },
      });
    });

    if (payload.status === 'PAID') {
      await dispatchUserNotification({
        prisma,
        userId: order.userId,
        title: `Payment Received for ${order.orderNumber}`,
        body: 'Your payment succeeded and your 3D print is entering production.',
        type: 'PAYMENT_PAID',
        linkUrl: '/track-order',
        gateway: effectiveGateway,
        sendSms: true,
        sendEmail: true,
      });
    }

    return { received: true, orderNumber: order.orderNumber, paymentStatus: payload.status };
  });

  app.patch('/api/v1/orders/:id/status', async (request) => {
    const auth = enforceAdminAccess(request, adminEnvGuard);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = updateStatusSchema.parse(request.body);

    const existing = await prisma.order.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          fromStatus: existing.status,
          toStatus: body.status,
          changedByUserId: auth?.userId ?? null,
          note: body.note ?? `Order transitioned to ${body.status}.`,
        },
      });

      return tx.order.update({
        where: { id: existing.id },
        data: {
          status: body.status,
          ...(body.trackingNumber !== undefined ? { trackingNumber: body.trackingNumber } : {}),
          ...(body.courierName !== undefined ? { courierName: body.courierName } : {}),
        },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    await dispatchUserNotification({
      prisma,
      userId: existing.userId,
      title: `Order ${existing.orderNumber}: ${body.status.replace('_', ' ')}`,
      body: body.trackingNumber
        ? `Courier ${body.courierName ?? ''} • Tracking: ${body.trackingNumber}`.trim()
        : body.note ?? `Your Printora order is now ${body.status.replace('_', ' ').toLowerCase()}.`,
      type: 'ORDER_UPDATE',
      linkUrl: '/track-order',
      gateway: effectiveGateway,
      sendSms: true,
      sendEmail: true,
    });

    return { order: serializeOrder(updated) };
  });

  // Soft delete order
  app.delete('/api/v1/orders/:id', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);

    const existing = await prisma.order.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    if (existing.userId !== auth.userId && auth.role === 'CUSTOMER') {
      await recordTamperAttempt({
        prisma,
        userId: auth.userId,
        ipAddress: request.ip,
        endpoint: `/api/v1/orders/${id}`,
        reason: 'Attempted unauthorized soft-delete of another user order.',
      });
    }

    await prisma.order.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), status: 'CANCELLED' },
    });
    return { softDeleted: true, id: existing.id };
  });

  app.post('/api/v1/orders/:orderNumber/cancel', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { orderNumber } = z.object({ orderNumber: z.string().min(3) }).parse(request.params);
    const body = z
      .object({
        reason: z.string().trim().min(3).max(200).default('Cancelled by customer'),
      })
      .parse(request.body ?? {});

    const existing = await prisma.order.findFirst({
      where: buildOrderLookupWhere(orderNumber),
      include: { items: true },
    });
    if (!existing) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    if (existing.userId !== auth.userId) {
      await recordTamperAttempt({
        prisma,
        userId: auth.userId,
        ipAddress: request.ip,
        endpoint: `/api/v1/orders/${orderNumber}/cancel`,
        reason: 'Attempted unauthorized cancel on another user order.',
      });
    }
    if (existing.status === 'CANCELLED') {
      throw new AppError('This order is already cancelled.', 400, 'ALREADY_CANCELLED');
    }
    if (['SHIPPED', 'DELIVERED'].includes(existing.status)) {
      throw new AppError(
        'Orders already shipped or delivered cannot be cancelled. Submit a Return/Replacement request instead.',
        400,
        'CANNOT_CANCEL_SHIPPED'
      );
    }

    const nextPaymentStatus = existing.paymentStatus === 'PAID' ? 'REFUNDED' : existing.paymentStatus;
    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          fromStatus: existing.status,
          toStatus: 'CANCELLED',
          changedByUserId: auth.userId,
          note: `Customer cancelled: ${body.reason}`,
        },
      });
      await tx.orderReturnRequest.create({
        data: {
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          userId: auth.userId,
          type: 'CANCEL',
          reason: body.reason,
          status: 'APPROVED',
        },
      });
      return tx.order.update({
        where: { id: existing.id },
        data: { status: 'CANCELLED', paymentStatus: nextPaymentStatus },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          returnRequests: { orderBy: { createdAt: 'desc' } },
        },
      });
    });

    await Promise.allSettled([
      dispatchUserNotification({
        prisma,
        userId: existing.userId,
        title: `Order ${existing.orderNumber} Cancelled`,
        body:
          nextPaymentStatus === 'REFUNDED'
            ? 'Your order has been cancelled and refund initiated.'
            : 'Your order has been cancelled as requested.',
        type: 'ORDER_UPDATE',
        linkUrl: '/account',
        gateway: effectiveGateway,
        sendSms: true,
        sendEmail: true,
      }),
      notifyStudioAdmins({
        prisma,
        title: `Order Cancelled: ${existing.orderNumber}`,
        body: `Customer cancelled before shipping. Reason: ${body.reason}`,
        type: 'ORDER_CANCELLED',
        linkUrl: '/',
        gateway: effectiveGateway,
      }),
    ]);

    return { order: serializeOrder(updated) };
  });

  app.post('/api/v1/orders/:orderNumber/return-request', async (request, reply) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { orderNumber } = z.object({ orderNumber: z.string().min(3) }).parse(request.params);
    const body = z
      .object({
        type: z.enum(['RETURN', 'REPLACEMENT']).default('REPLACEMENT'),
        reason: z.string().trim().min(3).max(200),
        note: z.string().trim().max(1000).optional(),
        photoUrl: z.string().max(450_000).optional(),
      })
      .parse(request.body);

    const existing = await prisma.order.findFirst({
      where: buildOrderLookupWhere(orderNumber),
    });
    if (!existing) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    if (existing.userId !== auth.userId) {
      await recordTamperAttempt({
        prisma,
        userId: auth.userId,
        ipAddress: request.ip,
        endpoint: `/api/v1/orders/${orderNumber}/return-request`,
        reason: 'IDOR attempt to submit return on another user order.',
      });
    }

    const safePhoto =
      body.photoUrl &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(body.photoUrl)
        ? body.photoUrl
        : null;

    const reqRow = await prisma.orderReturnRequest.create({
      data: {
        orderId: existing.id,
        orderNumber: existing.orderNumber,
        userId: auth.userId,
        type: body.type,
        reason: body.reason,
        note: body.note ?? null,
        photoUrl: safePhoto,
        status: 'REQUESTED',
      },
    });

    await Promise.allSettled([
      dispatchUserNotification({
        prisma,
        userId: auth.userId,
        title: `${body.type === 'REPLACEMENT' ? 'Replacement' : 'Return'} Requested for ${existing.orderNumber}`,
        body: 'Our studio quality team received your request and will respond within 24 hours.',
        type: 'ORDER_UPDATE',
        linkUrl: '/account',
        gateway: effectiveGateway,
        sendEmail: true,
      }),
      notifyStudioAdmins({
        prisma,
        title: `${body.type} Request: ${existing.orderNumber}`,
        body: `Reason: ${body.reason}`,
        type: 'RETURN_REQUEST',
        linkUrl: '/',
        gateway: effectiveGateway,
      }),
    ]);

    return reply.status(201).send({ request: reqRow });
  });
}
