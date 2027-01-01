import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { calculateWeightBasedPricePaise } from '../services/pricingEngine.js';
import {
  ensureProductSizeVariantsPersisted,
  hasAdminManualPriceOverride,
  matchSizeVariantTier,
  resolveAuthoritativeLinePricing,
  resolvePricingPolicyKind,
} from '../services/sizePricingPolicy.js';
import {
  calculateDeliveryFeePaise,
  calculateFreeDeliveryRemainingPaise,
  DEFAULT_FREE_DELIVERY_THRESHOLD_PAISE,
  DEFAULT_STANDARD_DELIVERY_FEE_PAISE,
  getStoreDeliveryConfig,
} from '../services/deliveryConfig.js';
import { rejectTamperedPayloadFields } from '../services/securityGuard.js';
import { extractBearerToken, requireActiveSession } from '../utils/auth.js';

export const FREE_DELIVERY_THRESHOLD_PAISE = DEFAULT_FREE_DELIVERY_THRESHOLD_PAISE;
export const STANDARD_DELIVERY_FEE_PAISE = DEFAULT_STANDARD_DELIVERY_FEE_PAISE;

type CartActor =
  | { kind: 'user'; userId: string }
  | { kind: 'guest'; guestToken: string };

const addItemSchema = z.object({
  productId: z.string().uuid(),
  variantSku: z.string().trim().max(120).optional(),
  sizeLabel: z.string().trim().max(80).optional(),
  colorName: z.string().trim().max(80).optional(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  customWeightGrams: z.coerce.number().int().min(5).max(5000).optional(),
  customNote: z.string().trim().max(500).optional(),
});

const patchItemSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(20).optional(),
  savedForLater: z.boolean().optional(),
  customWeightGrams: z.coerce.number().int().min(5).max(5000).nullable().optional(),
  customNote: z.string().trim().max(500).nullable().optional(),
});

const mergeCartSchema = z.object({
  guestToken: z.string().trim().min(8).max(128).optional(),
});

function extractGuestToken(request: FastifyRequest): string | null {
  const raw = request.headers['x-guest-token'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  return trimmed;
}

async function resolveCartActor(
  request: FastifyRequest,
  prisma: PrismaClient,
  jwtSecret: string
): Promise<CartActor | null> {
  if (extractBearerToken(request)) {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    return { kind: 'user', userId: auth.userId };
  }
  const guestToken = extractGuestToken(request);
  if (guestToken) {
    return { kind: 'guest', guestToken };
  }
  return null;
}

async function getOrCreateActorCart(
  prisma: PrismaClient,
  actor: CartActor,
  createIfMissing = false
) {
  if (actor.kind === 'user') {
    let cart = await prisma.cart.findUnique({ where: { userId: actor.userId } });
    if (!cart && createIfMissing) {
      cart = await prisma.cart.create({ data: { userId: actor.userId } });
    }
    return cart;
  }

  let cart = await prisma.cart.findUnique({ where: { guestToken: actor.guestToken } });
  if (!cart && createIfMissing) {
    cart = await prisma.cart.create({ data: { guestToken: actor.guestToken } });
  }
  return cart;
}

async function buildCartResponse(prisma: PrismaClient, cartId: string | null) {
  const deliveryConfig = await getStoreDeliveryConfig(prisma);
  const standardDeliveryFeeInr = Math.round(deliveryConfig.standardDeliveryFeePaise / 100);
  const freeDeliveryThresholdInr = Math.round(deliveryConfig.freeShippingThresholdPaise / 100);

  if (!cartId) {
    return {
      items: [],
      savedForLater: [],
      summary: {
        itemCount: 0,
        subtotalMrpInr: 0,
        subtotalInr: 0,
        discountInr: 0,
        bulkDiscountPercent: 0,
        bulkDiscountInr: 0,
        deliveryFeeInr: 0,
        standardDeliveryFeeInr,
        freeDeliveryThresholdInr,
        totalInr: 0,
        freeDeliveryRemainingInr: freeDeliveryThresholdInr,
      },
    };
  }

  const rows = await prisma.cartItem.findMany({
    where: { cartId, deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: {
      product: {
        include: {
          category: true,
          images: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
        },
      },
      variant: true,
    },
  });

  const activeItems = [];
  const savedForLater = [];
  let itemCount = 0;
  let subtotalMrpPaise = 0;
  let subtotalPaise = 0;

  for (const row of rows) {
    if (row.product.deletedAt || row.product.publishStatus !== 'PUBLISHED') {
      continue;
    }

    const policyPricing = resolveAuthoritativeLinePricing({
      product: row.product,
      variant: row.variant,
    });
    const baseSellingPaise = policyPricing.unitSellingPaise;
    const unitSellingPaise =
      row.customWeightGrams && row.product.isCustomizable
        ? Math.max(baseSellingPaise, calculateWeightBasedPricePaise(row.customWeightGrams))
        : baseSellingPaise;
    const unitMrpPaise = Math.max(unitSellingPaise, policyPricing.unitMrpPaise);
    const primaryImg =
      row.product.images.find((i) => i.cacheStatus === 'CACHED' && i.cdnUrl) ??
      row.product.images[0];

    const serialized = {
      id: row.id,
      productId: row.productId,
      slug: row.product.slug,
      name: row.product.name,
      categoryName: row.product.category.name,
      imageUrl: primaryImg?.cdnUrl ?? primaryImg?.sourceUrl ?? null,
      variantId: row.variantId,
      variantSku: row.variant?.sku ?? null,
      selectedSize: row.customWeightGrams
        ? `${row.customWeightGrams}g (Custom)`
        : policyPricing.resolvedSizeLabel,
      selectedColor: row.variant?.colorName ?? 'Obsidian Black',
      material: row.variant?.material ?? row.product.baseMaterial,
      customWeightGrams: row.customWeightGrams ?? undefined,
      unitPriceInr: Math.round(unitSellingPaise / 100),
      unitMrpInr: Math.round(unitMrpPaise / 100),
      quantity: row.quantity,
      lineTotalInr: Math.round((unitSellingPaise * row.quantity) / 100),
      customNote: row.customNote,
      savedForLater: row.savedForLater,
    };

    if (row.savedForLater) {
      savedForLater.push(serialized);
    } else {
      activeItems.push(serialized);
      itemCount += row.quantity;
      subtotalMrpPaise += unitMrpPaise * row.quantity;
      subtotalPaise += unitSellingPaise * row.quantity;
    }
  }

  const netSubtotalPaise = subtotalPaise;
  const deliveryFeePaise = calculateDeliveryFeePaise(
    netSubtotalPaise,
    itemCount,
    deliveryConfig
  );
  const totalPaise = netSubtotalPaise + deliveryFeePaise;

  return {
    items: activeItems,
    savedForLater,
    summary: {
      itemCount,
      subtotalMrpInr: Math.round(subtotalPaise / 100),
      subtotalInr: Math.round(subtotalPaise / 100),
      discountInr: 0,
      bulkDiscountPercent: 0,
      bulkDiscountInr: 0,
      deliveryFeeInr: Math.round(deliveryFeePaise / 100),
      standardDeliveryFeeInr,
      freeDeliveryThresholdInr,
      totalInr: Math.round(totalPaise / 100),
      freeDeliveryRemainingInr: Math.round(
        calculateFreeDeliveryRemainingPaise(netSubtotalPaise, deliveryConfig) / 100
      ),
    },
  };
}

export async function registerCartRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  jwtSecret: string
) {
  // Cart works for both guests (via x-guest-token) and authenticated users
  app.get('/api/v1/cart', async (request) => {
    const actor = await resolveCartActor(request, prisma, jwtSecret);
    if (!actor) {
      return buildCartResponse(prisma, null);
    }
    const cart = await getOrCreateActorCart(prisma, actor, false);
    return buildCartResponse(prisma, cart?.id ?? null);
  });

  app.post('/api/v1/cart/items', async (request, reply) => {
    const actor = await resolveCartActor(request, prisma, jwtSecret);
    if (!actor) {
      throw new AppError(
        'Missing guest cart token or active session',
        400,
        'CART_TOKEN_REQUIRED'
      );
    }
    await rejectTamperedPayloadFields({
      prisma,
      userId: actor.kind === 'user' ? actor.userId : null,
      ipAddress: request.ip,
      endpoint: '/api/v1/cart/items',
      body: request.body,
      forbiddenFields: ['unitPricePaise', 'sellingPricePaise', 'price', 'userId'],
    });

    const body = addItemSchema.parse(request.body);
    const [cart, product] = await Promise.all([
      getOrCreateActorCart(prisma, actor, true),
      prisma.product.findFirst({
        where: { id: body.productId, publishStatus: 'PUBLISHED', deletedAt: null },
        include: {
          category: { select: { slug: true } },
          variants: { where: { deletedAt: null } },
        },
      }),
    ]);
    if (!cart) {
      throw new AppError('Unable to initialize shopping cart', 500, 'CART_INIT_ERROR');
    }
    if (!product) {
      throw new AppError('Product not found or unavailable', 404, 'PRODUCT_NOT_FOUND');
    }
    if (product.isAvailable === false) {
      throw new AppError('This product is currently not available', 400, 'PRODUCT_OUT_OF_STOCK');
    }
    if (body.customWeightGrams !== undefined && !product.isCustomizable) {
      throw new AppError(
        'Custom weight options are not enabled for this product',
        400,
        'INVALID_PRINT_OPTION'
      );
    }

    const productRecord = product as typeof product & {
      category?: { slug?: string | null } | null;
      isAutoPriced?: boolean;
      priceOverridePaise?: number | null;
      isAvailable?: boolean;
      baseMaterial?: string;
    };
    const policyKind = resolvePricingPolicyKind(
      productRecord.category?.slug ?? null,
      productRecord.name
    );
    const manualOverride = hasAdminManualPriceOverride(productRecord);
    const activeVariants =
      !manualOverride && policyKind === 'size_tiers'
        ? await ensureProductSizeVariantsPersisted({
            prisma,
            product: {
              ...productRecord,
              baseMaterial: productRecord.baseMaterial ?? 'PLA+',
            },
          })
        : product.variants;

    const requestedTier =
      !manualOverride && policyKind === 'size_tiers'
        ? matchSizeVariantTier(body.sizeLabel, body.variantSku)
        : null;

    const matchedVariant =
      !manualOverride && (policyKind === 'lamp' || policyKind === 'helmet')
        ? null
        : (body.variantSku
            ? activeVariants.find((v) => v.sku === body.variantSku)
            : undefined) ??
          (requestedTier
            ? activeVariants.find((v) => v.sizeLabel === requestedTier.sizeLabel)
            : undefined) ??
          activeVariants.find(
            (v) =>
              (!body.sizeLabel || v.sizeLabel === body.sizeLabel) &&
              (!body.colorName || v.colorName === body.colorName)
          ) ??
          (requestedTier
            ? activeVariants.find((v) => v.sizeLabel === '8 cm')
            : undefined) ??
          activeVariants[0] ??
          null;

    if (
      (matchedVariant && !matchedVariant.inStock) ||
      (!matchedVariant && activeVariants.length > 0 && policyKind !== 'lamp' && activeVariants.every((v) => !v.inStock))
    ) {
      throw new AppError('This option is currently not available', 400, 'PRODUCT_OUT_OF_STOCK');
    }

    const existingItem = await prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: product.id,
        variantId: matchedVariant?.id ?? null,
        customWeightGrams: body.customWeightGrams ?? null,
        customNote: body.customNote ?? null,
        savedForLater: false,
        deletedAt: null,
      },
    });

    if (existingItem) {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: Math.min(20, existingItem.quantity + body.quantity) },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          variantId: matchedVariant?.id ?? null,
          quantity: body.quantity,
          customWeightGrams: body.customWeightGrams ?? null,
          customNote: body.customNote ?? null,
          savedForLater: false,
        },
      });
    }

    return reply.status(201).send(await buildCartResponse(prisma, cart.id));
  });

  app.patch('/api/v1/cart/items/:itemId', async (request) => {
    const actor = await resolveCartActor(request, prisma, jwtSecret);
    if (!actor) {
      throw new AppError(
        'Missing guest cart token or active session',
        400,
        'CART_TOKEN_REQUIRED'
      );
    }
    const { itemId } = z.object({ itemId: z.string().uuid() }).parse(request.params);
    await rejectTamperedPayloadFields({
      prisma,
      userId: actor.kind === 'user' ? actor.userId : null,
      ipAddress: request.ip,
      endpoint: `/api/v1/cart/items/${itemId}`,
      body: request.body,
      forbiddenFields: ['unitPricePaise', 'sellingPricePaise', 'price'],
    });
    const body = patchItemSchema.parse(request.body);

    const cart = await getOrCreateActorCart(prisma, actor, false);
    if (!cart) throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');

    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id, deletedAt: null },
      include: { product: { select: { isCustomizable: true } } },
    });
    if (!item) throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');
    if (
      body.customWeightGrams !== undefined &&
      body.customWeightGrams !== null &&
      !item.product.isCustomizable
    ) {
      throw new AppError(
        'Custom weight options are not enabled for this product',
        400,
        'INVALID_PRINT_OPTION'
      );
    }

    await prisma.cartItem.update({
      where: { id: item.id },
      data: {
        ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
        ...(body.savedForLater !== undefined ? { savedForLater: body.savedForLater } : {}),
        ...(body.customWeightGrams !== undefined ? { customWeightGrams: body.customWeightGrams } : {}),
        ...(body.customNote !== undefined ? { customNote: body.customNote } : {}),
      },
    });

    return buildCartResponse(prisma, cart.id);
  });

  // Soft delete cart item
  app.delete('/api/v1/cart/items/:itemId', async (request) => {
    const actor = await resolveCartActor(request, prisma, jwtSecret);
    if (!actor) {
      throw new AppError(
        'Missing guest cart token or active session',
        400,
        'CART_TOKEN_REQUIRED'
      );
    }
    const { itemId } = z.object({ itemId: z.string().uuid() }).parse(request.params);

    const cart = await getOrCreateActorCart(prisma, actor, false);
    if (!cart) throw new AppError('Cart not found', 404, 'CART_NOT_FOUND');

    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id, deletedAt: null },
    });
    if (!item) throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');

    await prisma.cartItem.update({
      where: { id: item.id },
      data: { deletedAt: new Date() },
    });
    return buildCartResponse(prisma, cart.id);
  });

  // Soft delete all active cart items
  app.delete('/api/v1/cart', async (request) => {
    const actor = await resolveCartActor(request, prisma, jwtSecret);
    if (!actor) {
      return buildCartResponse(prisma, null);
    }
    const cart = await getOrCreateActorCart(prisma, actor, false);
    if (cart) {
      await prisma.cartItem.updateMany({
        where: { cartId: cart.id, savedForLater: false, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    return buildCartResponse(prisma, cart?.id ?? null);
  });

  // Merge guest cart items into the authenticated user's cart after login/signup
  app.post('/api/v1/cart/merge', async (request) => {
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const body = mergeCartSchema.parse(request.body ?? {});
    const guestToken = body.guestToken ?? extractGuestToken(request);

    if (!guestToken) {
      const existingUserCart = await getOrCreateActorCart(
        prisma,
        { kind: 'user', userId: auth.userId },
        false
      );
      return buildCartResponse(prisma, existingUserCart?.id ?? null);
    }

    const userCartId = await prisma.$transaction(async (tx) => {
      const guestCart = await tx.cart.findUnique({
        where: { guestToken },
        include: { items: { where: { deletedAt: null } } },
      });

      let userCart = await tx.cart.findUnique({ where: { userId: auth.userId } });
      if (!guestCart || guestCart.items.length === 0) {
        if (guestCart) {
          await tx.cart.delete({ where: { id: guestCart.id } }).catch(() => {});
        }
        return userCart?.id ?? null;
      }

      if (!userCart) {
        userCart = await tx.cart.create({ data: { userId: auth.userId } });
      }

      for (const item of guestCart.items) {
        const duplicate = await tx.cartItem.findFirst({
          where: {
            cartId: userCart.id,
            productId: item.productId,
            variantId: item.variantId,
            customNote: item.customNote,
            savedForLater: item.savedForLater,
            deletedAt: null,
          },
        });

        if (duplicate) {
          await tx.cartItem.update({
            where: { id: duplicate.id },
            data: { quantity: Math.min(20, duplicate.quantity + item.quantity) },
          });
          await tx.cartItem.update({
            where: { id: item.id },
            data: { deletedAt: new Date() },
          });
        } else {
          await tx.cartItem.update({
            where: { id: item.id },
            data: { cartId: userCart.id },
          });
        }
      }

      await tx.cart.delete({ where: { id: guestCart.id } }).catch(() => {});
      return userCart.id;
    });

    return buildCartResponse(prisma, userCartId);
  });
}
