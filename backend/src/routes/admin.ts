import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import { isFirestoreEnabledForEnv } from '../db/firestore.js';
import { createProviderByType } from '../integrations/makerworld/providerFactory.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  runMakerWorldSync,
  syncMakerWorldCollection,
} from '../services/catalogSyncService.js';
import { PASTED_TRENDING_COLLECTION_HIGHLIGHTS } from './catalog.js';
import {
  listFirestoreProductReviews,
  softDeleteFirestoreProductReview,
} from '../services/firestoreStore.js';
import {
  isNeonOverflowActive,
  isOffloadedStub,
  resolveMakerWorldRawPayload,
} from '../services/storageOverflowService.js';
import { cacheProductImages } from '../services/imageCacheService.js';
import {
  extractGalleryUrlsFromRawPayload,
  fetchPublicMakerWorldGallery,
} from '../services/galleryExtractor.js';
import { sendTransactionalEmail } from '../services/notificationGateway.js';
import {
  buildNotificationGatewayFromEnv,
  dispatchUserNotification,
} from '../services/notificationService.js';
import { sendTransactionalSms } from '../services/smsService.js';
import { isSafeExternalHttpUrl } from '../services/pipelineGuard.js';
import { calculateWeightBasedPricePaise } from '../services/pricingEngine.js';
import {
  buildSizeVariantSku,
  computeDiscountPercent,
  DEFAULT_SIZE_TIER,
  HELMET_FLAT_PRICE_PAISE,
  HELMET_MRP_PAISE,
  LAMP_FLAT_PRICE_PAISE,
  LAMP_MRP_PAISE,
  resolveCatalogPolicyPricing,
  resolvePricingPolicyKind,
  SIZE_VARIANT_TIERS,
} from '../services/sizePricingPolicy.js';
import { enforceAdminAccess } from '../utils/auth.js';
import { invalidateAllCatalogCaches } from '../utils/responseCache.js';
import { resolveStorageDir } from '../utils/storagePath.js';

const PRODUCT_MODEL_DIR = resolveStorageDir('product-models');
const CUSTOM_MODEL_DIR = resolveStorageDir('custom-models');
const ALLOWED_MODEL_EXTENSIONS = new Set(['.stl', '.obj', '.3mf']);
const MAX_MODEL_FILE_BYTES = 25 * 1024 * 1024;

function extractRawDownloadUrl(rawPayload: unknown): string | null {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return null;
  }
  const obj = rawPayload as Record<string, unknown>;
  const modelObj =
    obj.model && typeof obj.model === 'object' && !Array.isArray(obj.model)
      ? (obj.model as Record<string, unknown>)
      : obj;

  for (const key of ['stlUrl', 'threeMfUrl', '3mfUrl', 'downloadUrl', 'modelFileUrl', 'fileUrl']) {
    const val = modelObj[key] ?? obj[key];
    if (typeof val === 'string' && isSafeExternalHttpUrl(val.trim())) {
      return val.trim();
    }
  }
  return null;
}

function contentTypeForModelExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.stl':
      return 'model/stl';
    case '.3mf':
      return 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml';
    case '.obj':
      return 'text/plain; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  env: AppEnv
) {
  const ensureAdminAccess = (request: Parameters<typeof enforceAdminAccess>[0]) => {
    enforceAdminAccess(request, env);
  };
  const gateway = buildNotificationGatewayFromEnv(env);

  app.get('/api/v1/admin/overview', async (request) => {
    ensureAdminAccess(request);

    const [
      orders,
      activeProductsCount,
      archivedProductsCount,
      totalCustomersCount,
      customQuotesCount,
      recentSyncLogs,
      syncSourcesCount,
    ] = await Promise.all([
      prisma.order.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { fullName: true, phone: true, email: true } },
          items: { select: { id: true, quantity: true } },
        },
      }),
      prisma.product.count({ where: { publishStatus: 'PUBLISHED', deletedAt: null } }),
      prisma.product.count({ where: { publishStatus: 'ARCHIVED' } }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.customPrintQuote.count({ where: { deletedAt: null } }),
      prisma.catalogSyncLog.findMany({
        orderBy: { startedAt: 'desc' },
        take: 10,
      }),
      prisma.syncSource.count({ where: { isEnabled: true } }),
    ]);

    const nonCancelled = orders.filter((o) => o.status !== 'CANCELLED');
    const totalRevenuePaise = nonCancelled.reduce((sum, o) => sum + o.totalAmountPaise, 0);
    const totalOrders = orders.length;
    const averageOrderValueInr =
      nonCancelled.length > 0
        ? Math.round(totalRevenuePaise / nonCancelled.length / 100)
        : 0;

    const unfulfilledOrdersCount = orders.filter(
      (o) => o.status === 'ORDER_PLACED' || o.status === 'PRINTING' || o.status === 'QUALITY_INSPECTION'
    ).length;
    const paidOrdersCount = orders.filter((o) => o.paymentStatus === 'PAID').length;
    const pendingPaymentOrdersCount = orders.filter((o) => o.paymentStatus === 'PENDING').length;
    const deliveredOrdersCount = orders.filter((o) => o.status === 'DELIVERED').length;

    return {
      metrics: {
        totalRevenueInr: Math.round(totalRevenuePaise / 100),
        totalOrders,
        averageOrderValueInr,
        unfulfilledOrdersCount,
        paidOrdersCount,
        pendingPaymentOrdersCount,
        deliveredOrdersCount,
        activeProductsCount,
        archivedProductsCount,
        totalCustomersCount,
        customQuotesCount,
        syncSourcesCount: syncSourcesCount + 2, // + built-in Bambu Lab MakerWorld & Sketchfab
      },
      recentOrders: orders.slice(0, 8).map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.user.fullName,
        customerPhone: o.user.phone,
        shippingAddress: o.shippingAddressSnapshot,
        totalAmountInr: Math.round(o.totalAmountPaise / 100),
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        status: o.status,
        itemsCount: o.items.reduce((sum, item) => sum + item.quantity, 0),
        createdAt: o.createdAt.toISOString(),
      })),
      recentSyncLogs: recentSyncLogs.map((l) => ({
        id: l.id,
        provider: l.provider,
        syncType: l.syncType,
        status: l.status,
        modelsFetched: l.modelsFetched,
        modelsCreated: l.modelsCreated,
        modelsUpdated: l.modelsUpdated,
        errorMessage: l.errorMessage,
        startedAt: l.startedAt.toISOString(),
        finishedAt: l.finishedAt?.toISOString() ?? null,
      })),
    };
  });

  app.get('/api/v1/admin/orders', async (request) => {
    ensureAdminAccess(request);
    const query = z
      .object({
        status: z.string().optional(),
        paymentStatus: z.string().optional(),
        q: z.string().optional(),
      })
      .parse(request.query);

    const orders = await prisma.order.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, phone: true, email: true } },
        items: {
          include: {
            product: {
              include: {
                makerworldRef: {
                  select: {
                    providerSource: true,
                    makerworldModelId: true,
                    makerworldUrl: true,
                    selectedProfileId: true,
                    estimatedFilamentG: true,
                    estimatedPrintTimeMin: true,
                    rawPayload: true,
                  },
                },
              },
            },
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    const qLower = query.q?.trim().toLowerCase() ?? '';
    const filtered = orders.filter((o) => {
      if (query.status === 'UNFULFILLED') {
        if (o.status === 'SHIPPED' || o.status === 'DELIVERED' || o.status === 'CANCELLED') {
          return false;
        }
      } else if (query.status && query.status !== 'ALL' && o.status !== query.status) {
        return false;
      }

      if (query.paymentStatus && query.paymentStatus !== 'ALL' && o.paymentStatus !== query.paymentStatus) {
        return false;
      }

      if (qLower) {
        const hay = `${o.orderNumber} ${o.user.fullName} ${o.user.phone ?? ''} ${o.user.email ?? ''} ${o.items.map((i) => i.productNameSnapshot).join(' ')}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }

      return true;
    });

    return {
      items: await Promise.all(
        filtered.map(async (o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          paymentStatus: o.paymentStatus,
          paymentMethod: o.paymentMethod,
          subtotalMrpInr: Math.round(o.subtotalMrpPaise / 100),
          discountInr: Math.round(o.discountPaise / 100),
          deliveryFeeInr: Math.round(o.deliveryFeePaise / 100),
          totalAmountInr: Math.round(o.totalAmountPaise / 100),
          trackingNumber: o.trackingNumber,
          courierName: o.courierName,
          shippingAddress: o.shippingAddressSnapshot,
          customer: {
            id: o.user.id,
            name: o.user.fullName,
            phone: o.user.phone,
            email: o.user.email,
          },
          createdAt: o.createdAt.toISOString(),
          itemsCount: o.items.reduce((s, i) => s + i.quantity, 0),
          items: await Promise.all(
            o.items.map(async (item) => {
              const rawPayload = item.product?.makerworldRef?.rawPayload;
              const resolvedRaw = isOffloadedStub(rawPayload)
                ? await resolveMakerWorldRawPayload(rawPayload)
                : rawPayload;
              const upstreamUrl =
                item.printFileUrlSnapshot ??
                item.product?.printFileUrl ??
                extractRawDownloadUrl(resolvedRaw);
          const hasLocalFile = Boolean(item.product?.printFileStorageKey);
          return {
            id: item.id,
            productId: item.productId,
            name: item.productNameSnapshot,
            imageUrl: item.imageUrlSnapshot,
            size: item.sizeSnapshot ?? 'Standard',
            color: item.colorSnapshot ?? 'Obsidian Black',
            material: item.materialSnapshot ?? 'PLA+',
            customNote: item.customNote,
            quantity: item.quantity,
            unitPriceInr: Math.round(item.unitPricePaise / 100),
            makerworldModelId:
              item.makerworldModelIdSnapshot ?? item.product?.makerworldRef?.makerworldModelId ?? null,
            makerworldUrl:
              item.makerworldUrlSnapshot ?? item.product?.makerworldRef?.makerworldUrl ?? null,
            makerworldProfileId:
              item.makerworldProfileIdSnapshot ?? item.product?.makerworldRef?.selectedProfileId ?? null,
            providerSource: item.product?.makerworldRef?.providerSource ?? 'studio',
            estimatedFilamentG: item.product?.makerworldRef?.estimatedFilamentG
              ? Number(item.product.makerworldRef.estimatedFilamentG)
              : null,
            estimatedPrintTimeMin: item.product?.makerworldRef?.estimatedPrintTimeMin ?? null,
            printFileName:
              item.printFileNameSnapshot ??
              item.product?.printFileName ??
              (hasLocalFile || upstreamUrl
                ? `${item.product?.slug ?? item.id}.stl`
                : null),
            hasDownloadablePrintFile: hasLocalFile || Boolean(upstreamUrl),
            printFileDownloadPath:
              hasLocalFile || upstreamUrl
                ? `/api/v1/admin/orders/${o.id}/items/${item.id}/print-file`
                : null,
          };
            })
          ),
          statusHistory: o.statusHistory.map((h) => ({
            fromStatus: h.fromStatus,
            toStatus: h.toStatus,
            note: h.note,
            createdAt: h.createdAt.toISOString(),
          })),
        }))
      ),
    };
  });

  app.patch('/api/v1/admin/orders/:orderId', async (request) => {
    ensureAdminAccess(request);
    const { orderId } = z.object({ orderId: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        status: z
          .enum([
            'ORDER_PLACED',
            'PRINTING',
            'QUALITY_INSPECTION',
            'SHIPPED',
            'DELIVERED',
            'CANCELLED',
          ])
          .optional(),
        paymentStatus: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']).optional(),
        discountInr: z.coerce.number().min(0).max(500_000).optional(),
        deliveryFeeInr: z.coerce.number().min(0).max(50_000).optional(),
        courierName: z.string().trim().max(120).optional(),
        trackingNumber: z.string().trim().max(120).optional(),
        note: z.string().trim().max(500).optional(),
        itemUpdates: z
          .array(
            z.object({
              id: z.string().uuid(),
              unitPriceInr: z.coerce.number().int().min(1).max(500_000).optional(),
              quantity: z.coerce.number().int().min(1).max(100).optional(),
              customNote: z.string().trim().max(500).optional(),
            })
          )
          .optional(),
      })
      .parse(request.body);

    const existing = await prisma.order.findFirst({
      where: { id: orderId, deletedAt: null },
      include: { items: true },
    });
    if (!existing) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      if (body.itemUpdates && body.itemUpdates.length > 0) {
        for (const itemUp of body.itemUpdates) {
          const matchedItem = existing.items.find((i) => i.id === itemUp.id);
          if (!matchedItem) continue;
          await tx.orderItem.update({
            where: { id: matchedItem.id },
            data: {
              ...(itemUp.unitPriceInr !== undefined
                ? {
                    unitPricePaise: itemUp.unitPriceInr * 100,
                    unitMrpPaise: Math.max(matchedItem.unitMrpPaise, itemUp.unitPriceInr * 100),
                  }
                : {}),
              ...(itemUp.quantity !== undefined ? { quantity: itemUp.quantity } : {}),
              ...(itemUp.customNote !== undefined ? { customNote: itemUp.customNote || null } : {}),
            },
          });
        }
      }

      const freshItems = await tx.orderItem.findMany({ where: { orderId: existing.id } });
      const itemsSubtotalMrpPaise = freshItems.reduce(
        (sum, item) => sum + Math.max(item.unitMrpPaise, item.unitPricePaise) * item.quantity,
        0
      );
      const itemsSubtotalSellingPaise = freshItems.reduce(
        (sum, item) => sum + item.unitPricePaise * item.quantity,
        0
      );

      const nextDiscountPaise =
        body.discountInr !== undefined
          ? Math.round(body.discountInr * 100)
          : body.itemUpdates?.length
          ? Math.max(0, itemsSubtotalMrpPaise - itemsSubtotalSellingPaise)
          : existing.discountPaise;

      const nextDeliveryFeePaise =
        body.deliveryFeeInr !== undefined
          ? Math.round(body.deliveryFeeInr * 100)
          : existing.deliveryFeePaise;

      const baseBeforeDiscountPaise = body.itemUpdates?.length
        ? itemsSubtotalMrpPaise
        : existing.subtotalMrpPaise;
      const nextTotalAmountPaise = Math.max(
        0,
        baseBeforeDiscountPaise - nextDiscountPaise + nextDeliveryFeePaise
      );

      const nextStatus = body.status ?? existing.status;
      if (nextStatus !== existing.status || (body.note && body.note.trim())) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: existing.id,
            fromStatus: existing.status,
            toStatus: nextStatus,
            note: body.note?.trim() || `Order updated to ${nextStatus}.`,
          },
        });
      }

      return tx.order.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          ...(body.paymentStatus ? { paymentStatus: body.paymentStatus } : {}),
          subtotalMrpPaise: baseBeforeDiscountPaise,
          discountPaise: nextDiscountPaise,
          deliveryFeePaise: nextDeliveryFeePaise,
          totalAmountPaise: nextTotalAmountPaise,
          ...(body.courierName !== undefined ? { courierName: body.courierName || null } : {}),
          ...(body.trackingNumber !== undefined ? { trackingNumber: body.trackingNumber || null } : {}),
          ...(body.note !== undefined ? { adminNotes: body.note || null } : {}),
        },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    if (updatedOrder.status !== existing.status || updatedOrder.paymentStatus !== existing.paymentStatus) {
      await dispatchUserNotification({
        prisma,
        userId: existing.userId,
        title: `Order ${updatedOrder.orderNumber}: ${updatedOrder.status.replace('_', ' ')}`,
        body: updatedOrder.trackingNumber
          ? `Courier ${updatedOrder.courierName ?? ''} • Tracking: ${updatedOrder.trackingNumber}`.trim()
          : body.note?.trim() ||
            `Order status: ${updatedOrder.status.replace('_', ' ')} • Payment: ${updatedOrder.paymentStatus}.`,
        type: 'ORDER_UPDATE',
        linkUrl: '/track-order',
        gateway,
        sendSms: true,
        sendEmail: true,
      }).catch(() => {});
    }

    return {
      updated: true,
      order: {
        id: updatedOrder.id,
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        paymentStatus: updatedOrder.paymentStatus,
        subtotalMrpInr: Math.round(updatedOrder.subtotalMrpPaise / 100),
        discountInr: Math.round(updatedOrder.discountPaise / 100),
        deliveryFeeInr: Math.round(updatedOrder.deliveryFeePaise / 100),
        totalAmountInr: Math.round(updatedOrder.totalAmountPaise / 100),
        courierName: updatedOrder.courierName,
        trackingNumber: updatedOrder.trackingNumber,
      },
    };
  });

  app.get('/api/v1/admin/orders/:orderId/items/:itemId/print-file', async (request, reply) => {
    ensureAdminAccess(request);
    const { orderId, itemId } = z
      .object({ orderId: z.string().uuid(), itemId: z.string().uuid() })
      .parse(request.params);

    const item = await prisma.orderItem.findFirst({
      where: { id: itemId, orderId },
      include: {
        product: {
          include: {
            makerworldRef: true,
          },
        },
      },
    });

    if (!item) {
      throw new AppError('Order item not found', 404, 'ORDER_ITEM_NOT_FOUND');
    }

    if (item.product?.printFileStorageKey) {
      const filePath = path.join(PRODUCT_MODEL_DIR, item.product.printFileStorageKey);
      const bytes = await fs.readFile(filePath).catch(() => null);
      if (bytes) {
        const ext = path.extname(item.product.printFileStorageKey) || '.stl';
        const downloadName = item.product.printFileName ?? `${item.product.slug}${ext}`;
        return reply
          .header('Content-Type', contentTypeForModelExt(ext))
          .header('Content-Disposition', `attachment; filename="${downloadName.replace(/"/g, '')}"`)
          .send(bytes);
      }
    }

    const resolvedRawForPrintFile = isOffloadedStub(item.product?.makerworldRef?.rawPayload)
      ? await resolveMakerWorldRawPayload(item.product?.makerworldRef?.rawPayload)
      : item.product?.makerworldRef?.rawPayload;
    const remoteUrl =
      item.printFileUrlSnapshot ??
      item.product?.printFileUrl ??
      extractRawDownloadUrl(resolvedRawForPrintFile);

    if (remoteUrl && isSafeExternalHttpUrl(remoteUrl)) {
      const upstream = await fetch(remoteUrl, { signal: AbortSignal.timeout(20_000) });
      if (upstream.ok) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        const fileName =
          item.printFileNameSnapshot ??
          item.product?.printFileName ??
          `${item.product?.slug ?? 'model'}.stl`;
        const ext = path.extname(fileName) || '.stl';
        return reply
          .header('Content-Type', contentTypeForModelExt(ext))
          .header('Content-Disposition', `attachment; filename="${fileName.replace(/"/g, '')}"`)
          .send(buf);
      }
    }

    throw new AppError(
      'No .STL/.3MF file attached to this product yet. Attach one below or download directly from the source model page.',
      404,
      'PRINT_FILE_NOT_ATTACHED',
      {
        makerworldUrl: item.makerworldUrlSnapshot ?? item.product?.makerworldRef?.makerworldUrl ?? null,
      }
    );
  });

  app.post(
    '/api/v1/admin/products/:id/print-file',
    { bodyLimit: 36 * 1024 * 1024 },
    async (request) => {
      ensureAdminAccess(request);
      const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
      const body = z
        .object({
          fileName: z.string().trim().min(3).max(255),
          dataBase64: z.string().optional(),
          printFileUrl: z.string().url().optional(),
        })
        .refine((d) => Boolean(d.dataBase64 || d.printFileUrl), {
          message: 'Provide either a base64 model file or a printFileUrl',
        })
        .parse(request.body);

      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      const product = await prisma.product.findFirst({
        where: isUuid ? { OR: [{ id }, { slug: id }] } : { slug: id },
      });
      if (!product) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      const ext = path.extname(body.fileName).toLowerCase();
      if (!ALLOWED_MODEL_EXTENSIONS.has(ext)) {
        throw new AppError(
          'Only .stl, .3mf, and .obj 3D model files are supported',
          400,
          'INVALID_MODEL_FORMAT'
        );
      }

      let storedKey: string | null = product.printFileStorageKey;
      if (body.dataBase64) {
        const cleanB64 = body.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
        const buf = Buffer.from(cleanB64, 'base64');
        if (buf.byteLength > MAX_MODEL_FILE_BYTES) {
          throw new AppError('Model file exceeds 25 MB limit', 400, 'MODEL_FILE_TOO_LARGE');
        }
        await fs.mkdir(PRODUCT_MODEL_DIR, { recursive: true });
        storedKey = `${product.id}-${crypto.randomBytes(4).toString('hex')}${ext}`;
        await fs.writeFile(path.join(PRODUCT_MODEL_DIR, storedKey), buf);
      }

      const safeFileName = path.basename(body.fileName).slice(0, 255);
      const updated = await prisma.product.update({
        where: { id: product.id },
        data: {
          printFileName: safeFileName,
          ...(storedKey ? { printFileStorageKey: storedKey } : {}),
          ...(body.printFileUrl ? { printFileUrl: body.printFileUrl } : {}),
        },
      });

      return {
        attached: true,
        productId: updated.id,
        printFileName: updated.printFileName,
        hasLocalPrintFile: Boolean(updated.printFileStorageKey),
        printFileUrl: updated.printFileUrl,
      };
    }
  );

  app.get('/api/v1/admin/products/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    const useFirestore = isFirestoreEnabledForEnv(env);
    const product = await prisma.product.findFirst({
      where: isUuid ? { OR: [{ id }, { slug: id }] } : { slug: id },
      include: {
        category: true,
        makerworldRef: true,
        variants: {
          where: { deletedAt: null },
          orderBy: [{ estimatedFilamentG: 'asc' }, { sizeLabel: 'asc' }],
        },
      },
    });
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const [firestoreReviews, prismaReviews] = await Promise.all([
      useFirestore ? listFirestoreProductReviews(product.id, 30).catch(() => []) : Promise.resolve(null),
      !useFirestore
        ? prisma.productReview.findMany({
            where: { productId: product.id, deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 30,
            include: { user: { select: { fullName: true } } },
          })
        : Promise.resolve([]),
    ]);

    const tierMap = new Map<
      string,
      {
        sizeLabel: string;
        priceInr: number;
        estimatedFilamentG: number | null;
        inStock: boolean;
        stockCount: number;
      }
    >();
    const policyPreview = resolveCatalogPolicyPricing({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      categorySlug: product.category.slug,
      baseMaterial: product.baseMaterial,
      sellingPricePaise: product.sellingPricePaise,
      mrpPaise: product.mrpPaise,
      discountPercent: product.discountPercent,
      isAutoPriced: product.isAutoPriced,
      priceOverridePaise: product.priceOverridePaise,
      isAvailable: product.isAvailable,
      variants: product.variants,
    });
    const sourceVariants =
      !policyPreview.isManualOverride && policyPreview.kind === 'lamp'
        ? []
        : !policyPreview.isManualOverride && policyPreview.kind === 'size_tiers'
          ? policyPreview.variantOptions.map((v) => ({
              sizeLabel: v.sizeLabel,
              sellingPricePaise: v.price * 100,
              priceDeltaPaise: v.priceDelta * 100,
              estimatedFilamentG: v.estimatedFilamentG,
              inStock: v.inStock,
              stockCount: 25,
            }))
          : product.variants;

    for (const v of sourceVariants) {
      const existingTier = tierMap.get(v.sizeLabel);
      const vPriceInr = Math.round(
        (v.sellingPricePaise ?? product.sellingPricePaise + v.priceDeltaPaise) / 100
      );
      if (!existingTier) {
        tierMap.set(v.sizeLabel, {
          sizeLabel: v.sizeLabel,
          priceInr: vPriceInr,
          estimatedFilamentG: v.estimatedFilamentG ? Number(v.estimatedFilamentG) : null,
          inStock: product.isAvailable && v.inStock,
          stockCount: v.stockCount,
        });
      } else {
        existingTier.inStock = existingTier.inStock || (product.isAvailable && v.inStock);
        existingTier.stockCount += v.stockCount;
      }
    }

    const baseWeightG = product.makerworldRef?.estimatedFilamentG
      ? Math.round(Number(product.makerworldRef.estimatedFilamentG))
      : Math.max(5, Math.round(policyPreview.sellingPricePaise / 500));

    return {
      product: {
        id: product.id,
        slug: product.slug,
        name: product.name,
        categoryName: product.category.name,
        priceInr: Math.round(policyPreview.sellingPricePaise / 100),
        mrpInr: Math.round(policyPreview.mrpPaise / 100),
        discountPercent: policyPreview.discountPercent,
        isAutoPriced: product.isAutoPriced,
        isAvailable: product.isAvailable,
        inStock:
          product.isAvailable &&
          (sourceVariants.length === 0 || sourceVariants.some((v) => v.inStock)),
        weightGrams: baseWeightG,
        ratingAvg: product.reviewCount > 0 ? Number(product.ratingAvg) : 0,
        reviewCount: product.reviewCount,
        publishStatus: product.publishStatus,
        variants: [...tierMap.values()],
        reviews: firestoreReviews
          ? firestoreReviews.map((r) => ({
              id: r.id,
              userName: r.userName,
              rating: r.rating,
              title: r.title,
              comment: r.comment,
              variantLabel: r.variantLabel,
              verifiedPurchase: r.isVerifiedPurchase,
              createdAt: r.createdAt,
            }))
          : prismaReviews.map((r) => ({
              id: r.id,
              userName: r.user.fullName,
              rating: r.rating,
              title: r.title,
              comment: r.comment,
              variantLabel: r.variantLabel,
              verifiedPurchase: r.isVerifiedPurchase,
              createdAt: r.createdAt.toISOString(),
            })),
      },
    };
  });

  app.patch('/api/v1/admin/products/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        name: z.string().trim().min(2).max(300).optional(),
        priceInr: z.coerce.number().int().min(1).max(500_000).optional(),
        mrpInr: z.coerce.number().int().min(1).max(500_000).optional(),
        discountPercent: z.coerce.number().int().min(0).max(90).optional(),
        weightGrams: z.coerce.number().int().min(5).max(5000).optional(),
        isAvailable: z.boolean().optional(),
        resetToAutoPrice: z.boolean().optional(),
        variantUpdates: z
          .array(
            z.object({
              sizeLabel: z.string().min(1),
              priceInr: z.coerce.number().int().min(1).max(500_000).optional(),
              inStock: z.boolean().optional(),
            })
          )
          .optional(),
      })
      .parse(request.body);

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const existing = await prisma.product.findFirst({
      where: isUuid ? { OR: [{ id }, { slug: id }] } : { slug: id },
      include: {
        category: { select: { slug: true } },
        makerworldRef: true,
        variants: { where: { deletedAt: null } },
      },
    });
    if (!existing) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const effectiveWeightG =
      body.weightGrams ??
      (existing.makerworldRef?.estimatedFilamentG
        ? Math.round(Number(existing.makerworldRef.estimatedFilamentG))
        : Math.max(5, Math.round(existing.sellingPricePaise / 500)));

    let nextSellingPaise = existing.sellingPricePaise;
    let nextMrpPaise = existing.mrpPaise;
    let nextDiscount = existing.discountPercent;
    let nextIsAutoPriced = existing.isAutoPriced;
    let nextOverridePaise = existing.priceOverridePaise;

    const policyKind = resolvePricingPolicyKind(
      (existing as { category?: { slug?: string | null } | null }).category?.slug ?? null,
      existing.name
    );

    if (body.resetToAutoPrice) {
      if (policyKind === 'lamp') {
        nextSellingPaise = LAMP_FLAT_PRICE_PAISE;
        nextMrpPaise = LAMP_MRP_PAISE;
        nextDiscount = computeDiscountPercent(nextMrpPaise, nextSellingPaise);
      } else if (policyKind === 'helmet') {
        nextSellingPaise = HELMET_FLAT_PRICE_PAISE;
        nextMrpPaise = HELMET_MRP_PAISE;
        nextDiscount = computeDiscountPercent(nextMrpPaise, nextSellingPaise);
      } else if (policyKind === 'size_tiers') {
        nextSellingPaise = DEFAULT_SIZE_TIER.pricePaise;
        nextMrpPaise = DEFAULT_SIZE_TIER.mrpPaise;
        nextDiscount = computeDiscountPercent(nextMrpPaise, nextSellingPaise);
      } else {
        nextSellingPaise = calculateWeightBasedPricePaise(effectiveWeightG);
        nextMrpPaise = Math.round((nextSellingPaise * 1.25) / 100) * 100;
        nextDiscount = computeDiscountPercent(nextMrpPaise, nextSellingPaise);
      }
      nextIsAutoPriced = true;
      nextOverridePaise = null;
    } else if (
      body.priceInr !== undefined ||
      body.discountPercent !== undefined ||
      body.mrpInr !== undefined
    ) {
      if (body.priceInr !== undefined) {
        nextSellingPaise = body.priceInr * 100;
        nextOverridePaise = nextSellingPaise;
        nextIsAutoPriced = false;
      }

      if (body.discountPercent !== undefined) {
        nextDiscount = body.discountPercent;
        nextMrpPaise =
          nextDiscount === 0
            ? nextSellingPaise
            : Math.round(nextSellingPaise / (1 - nextDiscount / 100) / 100) * 100;
        nextIsAutoPriced = false;
      } else if (body.mrpInr !== undefined) {
        nextMrpPaise = Math.max(nextSellingPaise, body.mrpInr * 100);
        nextDiscount =
          nextMrpPaise > nextSellingPaise
            ? Math.round(((nextMrpPaise - nextSellingPaise) / nextMrpPaise) * 100)
            : 0;
        nextIsAutoPriced = false;
      } else if (nextMrpPaise < nextSellingPaise) {
        nextMrpPaise = nextSellingPaise;
        nextDiscount = 0;
      } else if (nextMrpPaise > nextSellingPaise) {
        nextDiscount = Math.round(((nextMrpPaise - nextSellingPaise) / nextMrpPaise) * 100);
      }
    }

    const nextIsAvailable = body.isAvailable ?? existing.isAvailable;

    const updated = await prisma.$transaction(async (tx) => {
      if (body.weightGrams !== undefined && existing.makerworldRefId) {
        await tx.makerWorldModel.update({
          where: { id: existing.makerworldRefId },
          data: { estimatedFilamentG: body.weightGrams },
        });
      }

      const savedProduct = await tx.product.update({
        where: { id: existing.id },
        data: {
          ...(body.name ? { name: body.name } : {}),
          sellingPricePaise: nextSellingPaise,
          mrpPaise: nextMrpPaise,
          discountPercent: nextDiscount,
          isAutoPriced: nextIsAutoPriced,
          priceOverridePaise: nextOverridePaise,
          isAvailable: nextIsAvailable,
        },
      });

      if (body.variantUpdates && body.variantUpdates.length > 0) {
        const updateBySize = new Map(body.variantUpdates.map((u) => [u.sizeLabel, u]));
        if (
          policyKind === 'size_tiers' &&
          typeof (tx.productVariant as { createMany?: unknown }).createMany === 'function'
        ) {
          const existingSizes = new Set(existing.variants.map((v) => v.sizeLabel));
          const missingRows = SIZE_VARIANT_TIERS.filter((t) => !existingSizes.has(t.sizeLabel)).map((t) => {
            const patch = updateBySize.get(t.sizeLabel);
            const vPaise = patch?.priceInr !== undefined ? patch.priceInr * 100 : t.pricePaise;
            const vStock = body.isAvailable !== undefined ? body.isAvailable && (patch?.inStock ?? true) : (patch?.inStock ?? true);
            return {
              productId: existing.id,
              sku: buildSizeVariantSku(existing.id || existing.slug, t.skuSuffix),
              sizeLabel: t.sizeLabel,
              colorName: 'Obsidian Black',
              colorHex: '#18181B',
              material: existing.baseMaterial || 'PLA+',
              scaleMultiplier: t.scaleMultiplier,
              priceDeltaPaise: vPaise - nextSellingPaise,
              sellingPricePaise: vPaise,
              estimatedFilamentG: t.estimatedGrams,
              inStock: vStock,
              stockCount: vStock ? 25 : 0,
            };
          });
          if (missingRows.length > 0) {
            await tx.productVariant.createMany({ data: missingRows, skipDuplicates: true });
          }
        }
        for (const variant of existing.variants) {
          const patch = updateBySize.get(variant.sizeLabel);
          const matchedCm = SIZE_VARIANT_TIERS.find((t) => t.sizeLabel === variant.sizeLabel);
          const vSellingPaise =
            patch?.priceInr !== undefined
              ? patch.priceInr * 100
              : body.resetToAutoPrice && policyKind === 'size_tiers' && matchedCm
              ? matchedCm.pricePaise
              : body.resetToAutoPrice && variant.estimatedFilamentG
              ? calculateWeightBasedPricePaise(Number(variant.estimatedFilamentG))
              : undefined;
          const vInStock =
            body.isAvailable !== undefined
              ? body.isAvailable && (patch?.inStock ?? true)
              : patch?.inStock;
          if (vSellingPaise !== undefined || vInStock !== undefined) {
            await tx.productVariant.update({
              where: { id: variant.id },
              data: {
                ...(vSellingPaise !== undefined
                  ? {
                      sellingPricePaise: vSellingPaise,
                      priceDeltaPaise: vSellingPaise - nextSellingPaise,
                    }
                  : {}),
                ...(vInStock !== undefined
                  ? {
                      inStock: vInStock,
                      stockCount: vInStock ? Math.max(variant.stockCount, 25) : 0,
                    }
                  : {}),
              },
            });
          }
        }
      } else if (body.isAvailable !== undefined || body.resetToAutoPrice) {
        for (const variant of existing.variants) {
          const resetVariantPaise =
            body.resetToAutoPrice && variant.estimatedFilamentG
              ? calculateWeightBasedPricePaise(Number(variant.estimatedFilamentG))
              : undefined;
          await tx.productVariant.update({
            where: { id: variant.id },
            data: {
              ...(resetVariantPaise !== undefined
                ? {
                    sellingPricePaise: resetVariantPaise,
                    priceDeltaPaise: resetVariantPaise - nextSellingPaise,
                  }
                : {}),
              ...(body.isAvailable !== undefined
                ? {
                    inStock: nextIsAvailable,
                    stockCount: nextIsAvailable ? Math.max(variant.stockCount, 25) : 0,
                  }
                : {}),
            },
          });
        }
      }

      return savedProduct;
    });

    invalidateAllCatalogCaches();

    if (!existing.isAvailable && updated.isAvailable) {
      void (async () => {
        const subs = await prisma.stockAlertSubscription.findMany({
          where: { productId: updated.id, notifiedAt: null },
          take: 100,
        });
        if (subs.length === 0) return;

        await prisma.stockAlertSubscription.updateMany({
          where: { id: { in: subs.map((s) => s.id) } },
          data: { notifiedAt: new Date() },
        });

        await Promise.allSettled(
          subs.map((s) =>
            s.userId
              ? dispatchUserNotification({
                  prisma,
                  userId: s.userId,
                  title: `Back in Stock: ${updated.name}`,
                  body: `Good news! "${updated.name}" is now available to order on Printora.`,
                  type: 'STOCK_ALERT',
                  linkUrl: `/product/${updated.slug}`,
                  gateway,
                  sendSms: true,
                  sendEmail: true,
                })
              : Promise.all([
                  s.email
                    ? sendTransactionalEmail({
                        to: s.email,
                        subject: `Back in Stock: ${updated.name}`,
                        title: `${updated.name} is Back in Stock`,
                        body: `You asked to be notified when "${updated.name}" returned. Order now before studio print slots fill up.`,
                        ctaLabel: 'View Product',
                        ctaUrl: `${gateway.storefrontBaseUrl ?? 'https://printoraofficial.vercel.app'}/product/${updated.slug}`,
                        config: gateway.email,
                      })
                    : Promise.resolve(),
                  s.phone
                    ? sendTransactionalSms({
                        phone: s.phone,
                        message: `Printora Alert: "${updated.name}" is back in stock! Order now.`,
                        sms: gateway.sms,
                      })
                    : Promise.resolve(),
                ])
          )
        );
      })().catch(() => {});
    }

    return {
      updated: true,
      product: {
        id: updated.id,
        slug: updated.slug,
        name: updated.name,
        priceInr: Math.round(updated.sellingPricePaise / 100),
        mrpInr: Math.round(updated.mrpPaise / 100),
        discountPercent: updated.discountPercent,
        isAutoPriced: updated.isAutoPriced,
        isAvailable: updated.isAvailable,
      },
    };
  });

  app.delete('/api/v1/admin/products/:productId/reviews/:reviewId', async (request) => {
    ensureAdminAccess(request);
    const { productId, reviewId } = z
      .object({ productId: z.string().uuid(), reviewId: z.string().min(1) })
      .parse(request.params);

    if (isFirestoreEnabledForEnv(env)) {
      const fsStats = await softDeleteFirestoreProductReview(productId, reviewId);
      if (!fsStats) {
        throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
      }
      await prisma.product.update({
        where: { id: productId },
        data: { ratingAvg: fsStats.ratingAvg, reviewCount: fsStats.reviewCount },
      });
      invalidateAllCatalogCaches();
      return {
        deleted: true,
        ratingAvg: fsStats.ratingAvg,
        reviewCount: fsStats.reviewCount,
      };
    }

    const existing = await prisma.productReview.findFirst({
      where: { id: reviewId, productId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
    }

    const stats = await prisma.$transaction(async (tx) => {
      await tx.productReview.update({
        where: { id: reviewId },
        data: { deletedAt: new Date() },
      });
      const agg = await tx.productReview.aggregate({
        where: { productId, deletedAt: null },
        _avg: { rating: true },
        _count: { _all: true },
      });
      const reviewCount = agg._count._all;
      const ratingAvg =
        reviewCount > 0 && agg._avg.rating !== null
          ? Number(Number(agg._avg.rating).toFixed(2))
          : 0;
      await tx.product.update({
        where: { id: productId },
        data: { ratingAvg, reviewCount },
      });
      return { ratingAvg, reviewCount };
    });

    invalidateAllCatalogCaches();
    return { deleted: true, ...stats };
  });

  app.get('/api/v1/admin/custom-quotes', async (request) => {
    ensureAdminAccess(request);
    const quotes = await prisma.customPrintQuote.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { fullName: true, phone: true, email: true } },
      },
    });

    return {
      items: quotes.map((q) => ({
        id: q.id,
        quoteNumber: q.quoteNumber,
        customerName: q.user?.fullName ?? 'Guest Customer',
        customerPhone: q.user?.phone ?? null,
        fileName: q.fileName,
        fileSizeBytes: q.fileSizeBytes,
        hasFile: Boolean(q.storedFileKey),
        downloadPath: q.storedFileKey ? `/api/v1/admin/custom-quotes/${q.id}/file` : null,
        material: q.material,
        colorName: q.colorName,
        sizeLabel: q.sizeLabel,
        quantity: q.quantity,
        instructions: q.instructions,
        estimatedUnitInr: Math.round(q.estimatedUnitPaise / 100),
        estimatedTotalInr: Math.round(q.estimatedTotalPaise / 100),
        status: q.status,
        createdAt: q.createdAt.toISOString(),
      })),
    };
  });

  app.get('/api/v1/admin/custom-quotes/:id/file', async (request, reply) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const quote = await prisma.customPrintQuote.findFirst({
      where: { id, deletedAt: null },
    });
    if (!quote || !quote.storedFileKey) {
      throw new AppError('Uploaded STL/3MF file not found for this quote', 404, 'FILE_NOT_FOUND');
    }

    const filePath = path.join(CUSTOM_MODEL_DIR, quote.storedFileKey);
    const bytes = await fs.readFile(filePath).catch(() => null);
    if (!bytes) {
      throw new AppError('Model file is missing from server storage', 404, 'FILE_NOT_FOUND');
    }

    const ext = path.extname(quote.fileName) || '.stl';
    return reply
      .header('Content-Type', contentTypeForModelExt(ext))
      .header('Content-Disposition', `attachment; filename="${quote.fileName.replace(/"/g, '')}"`)
      .send(bytes);
  });

  app.patch('/api/v1/admin/custom-quotes/:id/status', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const { status } = z
      .object({
        status: z.enum([
          'SUBMITTED',
          'QUOTED',
          'APPROVED',
          'IN_PRODUCTION',
          'COMPLETED',
        ]),
      })
      .parse(request.body);

    const updated = await prisma.customPrintQuote.update({
      where: { id },
      data: { status },
    });

    if (updated.userId) {
      await dispatchUserNotification({
        prisma,
        userId: updated.userId,
        title: `Custom Quote ${updated.quoteNumber}: ${updated.status.replace('_', ' ')}`,
        body: `Your custom 3D model quote (${updated.fileName}) is now ${updated.status.replace('_', ' ').toLowerCase()}.`,
        type: 'QUOTE_UPDATE',
        linkUrl: '/custom-printing',
        gateway,
        sendSms: true,
        sendEmail: true,
      }).catch(() => {});
    }

    return {
      quote: {
        id: updated.id,
        quoteNumber: updated.quoteNumber,
        status: updated.status,
      },
    };
  });

  app.get('/api/v1/admin/customers', async (request) => {
    ensureAdminAccess(request);
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        orders: {
          where: { deletedAt: null, status: { not: 'CANCELLED' } },
          select: { totalAmountPaise: true },
        },
      },
    });

    return {
      items: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        phone: u.phone,
        email: u.email,
        role: u.role,
        tier: u.tier,
        ordersCount: u.orders.length,
        totalSpentInr: Math.round(
          u.orders.reduce((sum, o) => sum + o.totalAmountPaise, 0) / 100
        ),
        createdAt: u.createdAt.toISOString(),
      })),
    };
  });

  app.get('/api/v1/admin/sync/sources', async (request) => {
    ensureAdminAccess(request);
    const customSources = await prisma.syncSource.findMany({
      orderBy: { createdAt: 'desc' },
    });

    const recentLogs = await prisma.catalogSyncLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: 15,
    });

    const builtInSources = [
      {
        id: 'builtin-bambulab-makerworld',
        name: 'Bambu Lab MakerWorld',
        providerType: 'fetchlayer',
        baseUrl: 'https://makerworld.com',
        defaultQuery: 'figurine',
        isEnabled: Boolean(env.FETCHLAYER_API_KEY?.trim()),
        configured: Boolean(env.FETCHLAYER_API_KEY?.trim()),
        builtIn: true,
        configHint: env.FETCHLAYER_API_KEY?.trim()
          ? 'Connected via FetchLayer API (MakerWorld-only catalog mode)'
          : 'Add FETCHLAYER_API_KEY in backend env to sync all Bambu Lab MakerWorld models',
        lastSyncedAt:
          recentLogs.find((l) => l.provider === 'fetchlayer')?.finishedAt?.toISOString() ?? null,
      },
    ];

    return {
      sources: [
        ...builtInSources,
        ...customSources.map((s) => ({
          id: s.id,
          name: s.name,
          providerType: s.providerType,
          baseUrl: s.baseUrl,
          defaultQuery: s.defaultQuery,
          isEnabled: s.isEnabled,
          configured: true,
          builtIn: false,
          configHint: s.lastSyncNote ?? s.baseUrl ?? 'Custom website JSON feed',
          lastSyncedAt: s.lastSyncedAt?.toISOString() ?? null,
        })),
      ],
      logs: recentLogs.map((l) => ({
        id: l.id,
        provider: l.provider,
        syncType: l.syncType,
        status: l.status,
        modelsFetched: l.modelsFetched,
        modelsCreated: l.modelsCreated,
        modelsUpdated: l.modelsUpdated,
        modelsSkippedLicense: l.modelsSkippedLicense,
        errorMessage: l.errorMessage,
        startedAt: l.startedAt.toISOString(),
        finishedAt: l.finishedAt?.toISOString() ?? null,
      })),
    };
  });

  app.post('/api/v1/admin/sync/sources', async (request, reply) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        name: z.string().trim().min(2).max(120),
        providerType: z
          .enum(['custom_site', 'fetchlayer', 'sketchfab', 'thingiverse', 'printables'])
          .default('custom_site'),
        baseUrl: z.string().url(),
        defaultQuery: z.string().trim().min(1).max(200).default('3d print'),
      })
      .parse(request.body);

    const created = await prisma.syncSource.create({
      data: {
        name: body.name,
        providerType: body.providerType,
        baseUrl: body.baseUrl,
        defaultQuery: body.defaultQuery,
        isEnabled: true,
      },
    });

    return reply.status(201).send({ source: created });
  });

  app.delete('/api/v1/admin/sync/sources/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    await prisma.syncSource.delete({ where: { id } });
    return { deleted: true, id };
  });

  app.post('/api/v1/admin/sync/run', async (request) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        providerType: z
          .enum(['fetchlayer', 'sketchfab', 'thingiverse', 'printables', 'custom_site'])
          .default('fetchlayer'),
        query: z.string().trim().min(1).max(200).default('figurine'),
        limit: z.coerce.number().int().min(1).max(2000).default(20),
        pages: z.coerce.number().int().min(1).max(5).default(1),
        cursor: z.string().trim().max(200).optional(),
        sortBy: z.enum(['relevance', 'trending', 'downloads', 'likes', 'newest']).optional(),
        sourceId: z.string().uuid().optional(),
        feedUrl: z.string().url().optional(),
        siteName: z.string().trim().max(120).optional(),
        fetchDetails: z.boolean().optional(),
        forceCategorySlug: z.string().trim().max(80).optional(),
        markActionFigureFeatured: z.boolean().optional(),
      })
      .parse(request.body);

    let feedUrl = body.feedUrl;
    let siteName = body.siteName;
    if (body.sourceId) {
      const source = await prisma.syncSource.findUnique({ where: { id: body.sourceId } });
      if (!source) {
        throw new AppError('Sync source not found', 404, 'SYNC_SOURCE_NOT_FOUND');
      }
      feedUrl = source.baseUrl ?? undefined;
      siteName = source.name;
    }

    const overflowCheck = await isNeonOverflowActive({ prisma, env });
    const provider = createProviderByType(env, body.providerType, { feedUrl, siteName });
    const summary = await runMakerWorldSync({
      prisma,
      provider,
      options: {
        query: body.query,
        limit: body.limit,
        pages: body.pages,
        cursor: body.cursor,
        sortBy: body.sortBy,
        fetchDetails: body.fetchDetails ?? env.SYNC_FETCH_DETAILS,
        cacheImages: true,
        autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
        allowOwnerApprovedMedia: true,
        autoPublishAllImported: true,
        overflowToFirestore: overflowCheck.active,
        forceCategorySlug: body.forceCategorySlug,
        markActionFigureFeatured: body.markActionFigureFeatured,
      },
    });

    if (body.sourceId) {
      await prisma.syncSource.update({
        where: { id: body.sourceId },
        data: {
          lastSyncedAt: new Date(),
          lastSyncNote: `Created ${summary.modelsCreated}, updated ${summary.modelsUpdated}, published ${summary.modelsPublished}`,
        },
      });
    }

    invalidateAllCatalogCaches();
    return { summary };
  });

  app.post('/api/v1/admin/sync/collection', async (request) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        collection: z.string().trim().min(2).max(500),
        limit: z.coerce.number().int().min(1).max(30).default(15),
        cursor: z.string().trim().max(200).optional(),
        fetchDetails: z.boolean().optional(),
        onlyNew: z.boolean().optional(),
      })
      .parse(request.body);

    const overflowCheck = await isNeonOverflowActive({ prisma, env });
    const provider = createProviderByType(env, 'fetchlayer');
    const summary = await syncMakerWorldCollection({
      prisma,
      provider,
      options: {
        collection: body.collection,
        limit: body.limit,
        pages: 1,
        cursor: body.cursor,
        fetchDetails: body.fetchDetails ?? false,
        onlyNew: body.onlyNew ?? false,
        cacheImages: true,
        autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
        allowOwnerApprovedMedia: true,
        autoPublishAllImported: true,
        overflowToFirestore: overflowCheck.active,
      },
    });

    invalidateAllCatalogCaches();
    return { summary };
  });

  app.post('/api/v1/admin/sync/action-figures', async (request) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        providers: z
          .array(z.enum(['fetchlayer', 'printables', 'sketchfab', 'thingiverse']))
          .optional(),
        pack: z.enum(['all', 'marvel_realistic', 'anime_realistic', 'trending_collection']).optional(),
        queries: z.array(z.string().trim().min(0).max(120)).max(80).optional(),
        categoryIds: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
        limitPerQuery: z.coerce.number().int().min(1).max(2000).default(2000),
        pagesPerQuery: z.coerce.number().int().min(1).max(5).default(1),
      })
      .parse(request.body ?? {});

    // Archive any low-quality dummy/kit-card models so only sculpted high-detail figures remain live.
    const now = new Date();
    const archivedDummies = await prisma.product.updateMany({
      where: {
        deletedAt: null,
        OR: [
          { name: { contains: 'dummy 13', mode: 'insensitive' } },
          { name: { contains: 'dummy13', mode: 'insensitive' } },
          { name: { contains: 'bambu 13', mode: 'insensitive' } },
          { name: { contains: 'lucky 13', mode: 'insensitive' } },
          { name: { contains: 'mini 13', mode: 'insensitive' } },
          { name: { contains: 'blank man', mode: 'insensitive' } },
          { name: { contains: 'kit card', mode: 'insensitive' } },
          { name: { contains: 'kit-card', mode: 'insensitive' } },
        ],
      },
      data: {
        publishStatus: 'ARCHIVED',
        deletedAt: now,
      },
    });

    // Move any misclassified single-piece mechanical prints out of anime-figures,
    // and ensure Marvel/superhero/action-figure statues in other categories are routed to anime-figures.
    const [animeCategory, toysCategory, figurinesCategory, architecturalCategory, gamingCategory] =
      await Promise.all([
        prisma.category.findUnique({ where: { slug: 'anime-figures' } }),
        prisma.category.findFirst({ where: { slug: { in: ['toys', 'architectural'] } } }),
        prisma.category.findUnique({ where: { slug: 'figurines' } }),
        prisma.category.findUnique({ where: { slug: 'architectural' } }),
        prisma.category.findUnique({ where: { slug: 'gaming' } }),
      ]);

    let recategorizedMisplaced = archivedDummies.count;
    if (animeCategory && toysCategory) {
      const moved = await prisma.product.updateMany({
        where: {
          categoryId: animeCategory.id,
          OR: [
            { name: { contains: 'in one piece', mode: 'insensitive' } },
            { name: { contains: 'printed in one', mode: 'insensitive' } },
            { name: { contains: 'compliant mechanism', mode: 'insensitive' } },
            { name: { contains: 'excavator', mode: 'insensitive' } },
            { name: { contains: 'tractor', mode: 'insensitive' } },
            { name: { contains: 'Submerged Era', mode: 'insensitive' } },
          ],
        },
        data: { categoryId: toysCategory.id },
      });
      recategorizedMisplaced = moved.count;
    }

    const secondaryIds = [
      figurinesCategory?.id,
      architecturalCategory?.id,
      toysCategory?.id,
      gamingCategory?.id,
    ].filter((id): id is string => Boolean(id) && id !== animeCategory?.id);
    if (animeCategory && secondaryIds.length > 0) {
      const promoted = await prisma.product.updateMany({
        where: {
          categoryId: { in: secondaryIds },
          NOT: [
            { name: { contains: 'lamp', mode: 'insensitive' } },
            { name: { contains: 'lantern', mode: 'insensitive' } },
            { name: { contains: 'lightbox', mode: 'insensitive' } },
            { name: { contains: 'keychain', mode: 'insensitive' } },
            { name: { contains: 'keyring', mode: 'insensitive' } },
            { name: { contains: 'in one piece', mode: 'insensitive' } },
            { name: { contains: 'printed in one', mode: 'insensitive' } },
            { name: { contains: 'compliant mechanism', mode: 'insensitive' } },
            { name: { contains: 'controller stand', mode: 'insensitive' } },
            { name: { contains: 'controller holder', mode: 'insensitive' } },
          ],
          OR: [
            { name: { contains: 'action figure', mode: 'insensitive' } },
            { name: { contains: 'iron man', mode: 'insensitive' } },
            { name: { contains: 'ironman', mode: 'insensitive' } },
            { name: { contains: 'captain america', mode: 'insensitive' } },
            { name: { contains: 'black panther', mode: 'insensitive' } },
            { name: { contains: 'doctor doom', mode: 'insensitive' } },
            { name: { contains: 'dr doom', mode: 'insensitive' } },
            { name: { contains: 'dr. doom', mode: 'insensitive' } },
            { name: { contains: 'doctor octopus', mode: 'insensitive' } },
            { name: { contains: 'doc ock', mode: 'insensitive' } },
            { name: { contains: 'spider-man', mode: 'insensitive' } },
            { name: { contains: 'spiderman', mode: 'insensitive' } },
            { name: { contains: 'deadpool', mode: 'insensitive' } },
            { name: { contains: 'wolverine', mode: 'insensitive' } },
            { name: { contains: 'marvel', mode: 'insensitive' } },
            { name: { contains: 'batman', mode: 'insensitive' } },
            { name: { contains: 'superman', mode: 'insensitive' } },
            { name: { contains: 'moon knight', mode: 'insensitive' } },
            { name: { contains: 'magneto', mode: 'insensitive' } },
            { name: { contains: 'thor', mode: 'insensitive' } },
            { name: { contains: 'silver surfer', mode: 'insensitive' } },
            { name: { contains: 'ultron', mode: 'insensitive' } },
            { name: { contains: 'mysterio', mode: 'insensitive' } },
            { name: { contains: 'daredevil', mode: 'insensitive' } },
            { name: { contains: 'omni man', mode: 'insensitive' } },
            { name: { contains: 'tmnt', mode: 'insensitive' } },
            { name: { contains: 'darth vader', mode: 'insensitive' } },
            { name: { contains: 'mandalorian', mode: 'insensitive' } },
            { name: { contains: 'frieren', mode: 'insensitive' } },
            { name: { contains: 'denji', mode: 'insensitive' } },
            { name: { contains: 'satoru gojo', mode: 'insensitive' } },
            { name: { contains: 'roronoa zoro', mode: 'insensitive' } },
            { name: { contains: 'igris', mode: 'insensitive' } },
            { name: { contains: 'spawn', mode: 'insensitive' } },
            { name: { contains: 'master chief', mode: 'insensitive' } },
            { name: { contains: 'cloud strife', mode: 'insensitive' } },
            { name: { contains: 'goku', mode: 'insensitive' } },
            { name: { contains: 'vegeta', mode: 'insensitive' } },
            { name: { contains: 'hulk', mode: 'insensitive' } },
            { name: { contains: 'venom', mode: 'insensitive' } },
          ],
        },
        data: { categoryId: animeCategory.id },
      });
      recategorizedMisplaced += promoted.count;
    }

    // Ensure any existing models matching the curated trending collection titles are pinned as trending.
    await prisma.product.updateMany({
      where: {
        deletedAt: null,
        OR: PASTED_TRENDING_COLLECTION_HIGHLIGHTS.map((kw) => ({
          name: { contains: kw, mode: 'insensitive' as const },
        })),
      },
      data: { isFeaturedTrending: true },
    });

    const MARVEL_REALISTIC_QUERIES = [
      'iron man statue figure',
      'thor captain america figure',
      'spiderman doctor octopus figure',
      'doctor doom half ironman',
      'black panther superhero figure',
      'marvel realistic bust statue',
    ];
    const ANIME_REALISTIC_QUERIES = [
      'one piece zoro luffy statue',
      'dragon ball goku vegeta statue',
      'naruto sasuke itachi statue',
      'jujutsu kaisen gojo statue',
      'demon slayer akaza tanjiro figure',
      'anime realistic display statue',
    ];
    const TRENDING_COLLECTION_QUERIES = [
      'Luffy Gear 5 Giant Fist Statue',
      'Goblin Norman Osborn Spiderman',
      'Deadpool Wolverine Explosive Alliance',
      'Spiderman Skull Bust Mysterio',
      'Doctor Doom Bust Symbiote Spider-Man',
      'Toji Fushiguro Ryomen Sukuna',
      'Bone Queen Skinning knife',
      'Iron Man Arc Reactor Pikachu Spark',
      'Yujiro Hanma Mew Mewtwo',
      'Sasuke Susanoo Voldemort Diorama',
      'Naruto Six Paths Cyclops Sentinel',
      'Sleeping 1989 Batmobile Rayquaza',
      'Omni-Man Black Panther Moon Knight',
      'Venom Charizard Venomized Blastoise',
      'War Machine Doctor Doom Sentinel Throne',
      'Magneto Davy Jones Jason Lucia GTA6',
    ];

    const targetProviders = body.providers ?? ['fetchlayer'];
    const queries =
      body.queries ??
      (body.pack === 'marvel_realistic'
        ? MARVEL_REALISTIC_QUERIES
        : body.pack === 'anime_realistic'
          ? ANIME_REALISTIC_QUERIES
          : body.pack === 'trending_collection'
            ? TRENDING_COLLECTION_QUERIES
            : [...MARVEL_REALISTIC_QUERIES, ...ANIME_REALISTIC_QUERIES]);

    const results: Array<{
      provider: string;
      query: string;
      fetched: number;
      created: number;
      updated: number;
      published: number;
      error?: string;
    }> = [];

    for (const providerType of targetProviders) {
      if (providerType === 'fetchlayer' && !env.FETCHLAYER_API_KEY?.trim()) continue;
      if (providerType === 'thingiverse' && !env.THINGIVERSE_API_TOKEN?.trim()) continue;

      const provider = createProviderByType(env, providerType);
      const printablesCategoryRuns =
        providerType === 'printables' && !body.queries
          ? [
              { query: '', categoryIds: body.categoryIds ?? ['36'] },
              { query: 'anime', categoryIds: ['36'] },
              { query: 'anime', categoryIds: ['14'] },
            ]
          : [];

      const providerJobs: Array<{ query: string; categoryIds?: string[] }> = [
        ...printablesCategoryRuns,
        ...queries.map((q) => ({ query: q, categoryIds: body.categoryIds })),
      ];

      const overflowCheck = await isNeonOverflowActive({ prisma, env });
      for (const job of providerJobs) {
        try {
          const summary = await runMakerWorldSync({
            prisma,
            provider,
            options: {
              query: job.query,
              categoryIds: job.categoryIds,
              sortBy: 'likes',
              limit: body.limitPerQuery,
              pages: body.pagesPerQuery,
              fetchDetails: false,
              cacheImages: true,
              autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
              allowOwnerApprovedMedia: true,
              autoPublishAllImported: true,
              overflowToFirestore: overflowCheck.active,
              ...(body.pack === 'trending_collection'
                ? { markCollectionFeatured: true }
                : { forceCategorySlug: 'anime-figures', markActionFigureFeatured: true }),
            },
          });
          results.push({
            provider: providerType,
            query: job.categoryIds?.length ? `${job.query || 'popular'} [cat:${job.categoryIds.join(',')}]` : job.query,
            fetched: summary.modelsFetched,
            created: summary.modelsCreated,
            updated: summary.modelsUpdated,
            published: summary.modelsPublished,
          });
        } catch (err) {
          results.push({
            provider: providerType,
            query: job.query,
            fetched: 0,
            created: 0,
            updated: 0,
            published: 0,
            error: err instanceof Error ? err.message : 'Sync failed',
          });
          // Stop querying this provider if quota/auth/Cloudflare blocked it
          break;
        }
      }
    }

    invalidateAllCatalogCaches();
    return {
      recategorizedMisplaced,
      totals: {
        fetched: results.reduce((s, r) => s + r.fetched, 0),
        created: results.reduce((s, r) => s + r.created, 0),
        updated: results.reduce((s, r) => s + r.updated, 0),
        published: results.reduce((s, r) => s + r.published, 0),
      },
      results,
    };
  });

  app.post('/api/v1/admin/catalog/makerworld-only', async (request) => {
    ensureAdminAccess(request);
    const now = new Date();
    const nonMakerWorldRefWhere = {
      AND: [
        { providerSource: { notIn: ['fetchlayer', 'apish'] } },
        { NOT: { makerworldUrl: { contains: 'makerworld.com', mode: 'insensitive' as const } } },
      ],
    };

    const [archivedProducts, archivedModels, remainingPublishedCount] = await prisma.$transaction(
      async (tx) => {
        const prodRes = await tx.product.updateMany({
          where: {
            deletedAt: null,
            makerworldRef: nonMakerWorldRefWhere,
          },
          data: {
            publishStatus: 'ARCHIVED',
            deletedAt: now,
          },
        });

        const mwRes = await tx.makerWorldModel.updateMany({
          where: {
            deletedAt: null,
            ...nonMakerWorldRefWhere,
          },
          data: {
            syncStatus: 'REMOVED_UPSTREAM',
            deletedAt: now,
          },
        });

        const remaining = await tx.product.count({
          where: {
            publishStatus: 'PUBLISHED',
            deletedAt: null,
          },
        });

        return [prodRes.count, mwRes.count, remaining] as const;
      }
    );

    invalidateAllCatalogCaches();
    return {
      archivedProductsCount: archivedProducts,
      archivedUpstreamModelsCount: archivedModels,
      remainingPublishedCount,
    };
  });

  app.post('/api/v1/admin/sync/enrich-images', async (request) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        mode: z.enum(['free_cache', 'fetchlayer']).default('free_cache'),
        batchLimit: z.coerce.number().int().min(1).max(35).default(20),
      })
      .parse(request.body ?? {});

    if (body.mode === 'fetchlayer' && !env.FETCHLAYER_API_KEY?.trim()) {
      throw new AppError(
        'FETCHLAYER_API_KEY is required on the server for FetchLayer gallery enrichment.',
        400,
        'FETCHLAYER_KEY_MISSING'
      );
    }

    const provider = createProviderByType(env, 'fetchlayer');
    const candidatesRaw = await prisma.product.findMany({
      where: {
        publishStatus: 'PUBLISHED',
        deletedAt: null,
        makerworldRefId: { not: null },
      },
      orderBy: [{ isFeaturedTrending: 'desc' }, { externalPrintsCount: 'desc' }],
      take: 300,
      select: {
        id: true,
        tags: true,
        isFeaturedTrending: true,
        externalPrintsCount: true,
        images: {
          where: { deletedAt: null },
          select: { id: true, sourceUrl: true },
        },
        makerworldRef: {
          select: {
            id: true,
            makerworldModelId: true,
            makerworldUrl: true,
            rawPayload: true,
          },
        },
      },
    });

    const priorityScore = (p: (typeof candidatesRaw)[number]) => {
      let s = 0;
      if (p.tags.includes('owner-collection')) s += 3000;
      if (p.tags.includes('action-figure-featured')) s += 2000;
      if (p.isFeaturedTrending) s += 500;
      return s + Math.min(200, Math.log10((p.externalPrintsCount ?? 0) + 1) * 30);
    };

    const singleImageTargets = candidatesRaw
      .filter((p) => p.images.length <= 1 && Boolean(p.makerworldRef?.makerworldModelId))
      .sort((a, b) => priorityScore(b) - priorityScore(a));

    const batch = singleImageTargets.slice(0, body.batchLimit);
    let processed = 0;
    let enrichedProducts = 0;
    let addedImages = 0;
    let creditsUsed = 0;
    let stopBatch = false;

    const workerCount = body.mode === 'fetchlayer' ? 3 : 5;
    let cursorIdx = 0;

    await Promise.all(
      Array.from({ length: Math.min(workerCount, batch.length) }, async () => {
        while (cursorIdx < batch.length && !stopBatch) {
          const item = batch[cursorIdx++];
          if (!item?.makerworldRef) continue;
          processed++;
          const existingSources = item.images.map((img) => img.sourceUrl);

          try {
            let discoveredUrls: string[] = [];
            if (body.mode === 'free_cache') {
              const resolvedRaw = isOffloadedStub(item.makerworldRef.rawPayload)
                ? await resolveMakerWorldRawPayload(item.makerworldRef.rawPayload).catch(() => null)
                : item.makerworldRef.rawPayload;
              discoveredUrls = extractGalleryUrlsFromRawPayload(resolvedRaw, existingSources, 8);
              if (discoveredUrls.length <= 1 && item.makerworldRef.makerworldUrl) {
                const publicUrls = await fetchPublicMakerWorldGallery(
                  item.makerworldRef.makerworldUrl,
                  2_500
                );
                discoveredUrls = extractGalleryUrlsFromRawPayload(
                  { images: publicUrls },
                  discoveredUrls,
                  8
                );
              }
            } else {
              const detailRes = await provider.getModelById(item.makerworldRef.makerworldModelId);
              creditsUsed += detailRes.creditsOrRequestsUsed ?? 1;
              if (detailRes.model) {
                discoveredUrls = extractGalleryUrlsFromRawPayload(
                  {
                    images: detailRes.model.imageUrls,
                    rawPayload: detailRes.model.rawPayload,
                  },
                  existingSources,
                  8
                );
              }
            }

            if (discoveredUrls.length > existingSources.length) {
              const imgSummary = await cacheProductImages({
                prisma,
                productId: item.id,
                imageUrls: discoveredUrls,
                provider,
                rightsStatus: 'OWNER_APPROVED',
                sourceType: 'MAKERWORLD',
              });
              if (imgSummary.recorded > existingSources.length) {
                enrichedProducts++;
                addedImages += imgSummary.recorded - existingSources.length;
              }
            }
          } catch (err) {
            if (
              body.mode === 'fetchlayer' &&
              err instanceof AppError &&
              (err.statusCode === 401 || err.statusCode === 402 || err.statusCode === 429)
            ) {
              stopBatch = true;
            }
          }
        }
      })
    );

    if (enrichedProducts > 0) {
      invalidateAllCatalogCaches();
    }

    return {
      mode: body.mode,
      processed,
      enrichedProducts,
      addedImages,
      creditsUsed,
      remainingSingleImageCount: Math.max(0, singleImageTargets.length - enrichedProducts),
    };
  });
}
