import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import { createProviderByType } from '../integrations/makerworld/providerFactory.js';
import { AppError } from '../middleware/errorHandler.js';
import { runMakerWorldSync } from '../services/catalogSyncService.js';
import { isSafeExternalHttpUrl } from '../services/pipelineGuard.js';
import { requireAdminUser } from '../utils/auth.js';
import { invalidateAllCatalogCaches } from '../utils/responseCache.js';

const PRODUCT_MODEL_DIR = path.resolve(process.cwd(), 'storage', 'product-models');
const CUSTOM_MODEL_DIR = path.resolve(process.cwd(), 'storage', 'custom-models');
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
  const ensureAdminAccess = (request: Parameters<typeof requireAdminUser>[0]) => {
    if (env.REQUIRE_ADMIN_AUTH) {
      requireAdminUser(request, env.AUTH_JWT_SECRET);
    }
  };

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
      items: filtered.map((o) => ({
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
        items: o.items.map((item) => {
          const upstreamUrl =
            item.printFileUrlSnapshot ??
            item.product?.printFileUrl ??
            extractRawDownloadUrl(item.product?.makerworldRef?.rawPayload);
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
        }),
        statusHistory: o.statusHistory.map((h) => ({
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          note: h.note,
          createdAt: h.createdAt.toISOString(),
        })),
      })),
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

    const remoteUrl =
      item.printFileUrlSnapshot ??
      item.product?.printFileUrl ??
      extractRawDownloadUrl(item.product?.makerworldRef?.rawPayload);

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
          ? 'Connected via FetchLayer API'
          : 'Add FETCHLAYER_API_KEY in backend env to sync all Bambu Lab MakerWorld models',
        lastSyncedAt:
          recentLogs.find((l) => l.provider === 'fetchlayer')?.finishedAt?.toISOString() ?? null,
      },
      {
        id: 'builtin-sketchfab',
        name: 'Sketchfab 3D Library',
        providerType: 'sketchfab',
        baseUrl: 'https://sketchfab.com',
        defaultQuery: '3d print sculpture',
        isEnabled: true,
        configured: true,
        builtIn: true,
        configHint: env.SKETCHFAB_API_TOKEN?.trim()
          ? 'Connected with Sketchfab API token'
          : 'Public downloadable 3D models enabled',
        lastSyncedAt:
          recentLogs.find((l) => l.provider === 'sketchfab')?.finishedAt?.toISOString() ?? null,
      },
      {
        id: 'builtin-thingiverse',
        name: 'Thingiverse',
        providerType: 'thingiverse',
        baseUrl: 'https://www.thingiverse.com',
        defaultQuery: '3d print',
        isEnabled: Boolean(env.THINGIVERSE_API_TOKEN?.trim()),
        configured: Boolean(env.THINGIVERSE_API_TOKEN?.trim()),
        builtIn: true,
        configHint: env.THINGIVERSE_API_TOKEN?.trim()
          ? 'Connected with Thingiverse API token'
          : 'Add THINGIVERSE_API_TOKEN in backend env to enable Thingiverse STL sync',
        lastSyncedAt:
          recentLogs.find((l) => l.provider === 'thingiverse')?.finishedAt?.toISOString() ?? null,
      },
      {
        id: 'builtin-printables',
        name: 'Printables.com',
        providerType: 'printables',
        baseUrl: 'https://www.printables.com',
        defaultQuery: 'action figure',
        isEnabled: true,
        configured: true,
        builtIn: true,
        configHint: env.PRINTABLES_API_URL?.trim()
          ? `Connected via ${env.PRINTABLES_API_URL}`
          : 'Printables GraphQL API (or set PRINTABLES_API_URL relay if Cloudflare blocks direct calls)',
        lastSyncedAt:
          recentLogs.find((l) => l.provider === 'printables')?.finishedAt?.toISOString() ?? null,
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
        limit: z.coerce.number().int().min(1).max(25).default(8),
        pages: z.coerce.number().int().min(1).max(5).default(1),
        sourceId: z.string().uuid().optional(),
        feedUrl: z.string().url().optional(),
        siteName: z.string().trim().max(120).optional(),
        fetchDetails: z.boolean().optional(),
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

    const provider = createProviderByType(env, body.providerType, { feedUrl, siteName });
    const summary = await runMakerWorldSync({
      prisma,
      provider,
      options: {
        query: body.query,
        limit: body.limit,
        pages: body.pages,
        fetchDetails: body.fetchDetails ?? env.SYNC_FETCH_DETAILS,
        cacheImages: true,
        autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
        allowOwnerApprovedMedia: true,
        autoPublishAllImported: true,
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

  app.post('/api/v1/admin/sync/action-figures', async (request) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        providers: z
          .array(z.enum(['fetchlayer', 'printables', 'sketchfab', 'thingiverse']))
          .optional(),
        queries: z.array(z.string().trim().min(0).max(120)).max(80).optional(),
        categoryIds: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
        limitPerQuery: z.coerce.number().int().min(1).max(24).default(24),
        pagesPerQuery: z.coerce.number().int().min(1).max(5).default(1),
      })
      .parse(request.body ?? {});

    // Move any misclassified single-piece mechanical prints or scenes out of anime-figures
    const [animeCategory, toysCategory] = await Promise.all([
      prisma.category.findUnique({ where: { slug: 'anime-figures' } }),
      prisma.category.findFirst({ where: { slug: { in: ['toys', 'architectural'] } } }),
    ]);

    let recategorizedMisplaced = 0;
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

    const targetProviders = body.providers ?? ['printables', 'sketchfab', 'fetchlayer'];
    const queries = body.queries ?? [
      'dummy 13',
      'anime figure',
      'action figure',
      'tanjiro figure',
      'tanjiro bust',
      'demon slayer sword',
      'demon slayer figure',
      'luffy figure',
      'one piece figure',
      'zoro figure',
      'naruto figure',
      'kakashi figure',
      'goku figure',
      'vegeta bust',
      'dragon ball figure',
      'gojo figure',
      'sukuna figure',
      'jujutsu kaisen figure',
      'attack on titan figure',
      'eren yeager',
      'levi ackerman',
      'chainsaw man figure',
      'solo leveling figure',
      'black clover',
      'death note ryuk',
      'bleach ichigo',
      'my hero academia figure',
      'frieren',
    ];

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
}
