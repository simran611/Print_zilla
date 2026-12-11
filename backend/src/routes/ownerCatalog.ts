import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { requireAdminUser } from '../utils/auth.js';
import { invalidateAllCatalogCaches } from '../utils/responseCache.js';

const targetParamSchema = z.object({
  id: z.string().min(1),
});

async function findProductByIdOrSlug(prisma: PrismaClient, idOrSlug: string) {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  return prisma.product.findFirst({
    where: isUuid ? { OR: [{ id: idOrSlug }, { slug: idOrSlug }] } : { slug: idOrSlug },
    include: {
      makerworldRef: true,
      images: {
        where: { cacheStatus: 'CACHED', cachedStorageKey: { not: null } },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
}

async function archiveProductForOwner(prisma: PrismaClient, idOrSlug: string) {
  const existing = await findProductByIdOrSlug(prisma, idOrSlug);
  if (!existing) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const now = new Date();
    if (existing.makerworldRefId) {
      await tx.makerWorldModel.update({
        where: { id: existing.makerworldRefId },
        data: { syncStatus: 'REMOVED_UPSTREAM', deletedAt: now },
      });
    }

    return tx.product.update({
      where: { id: existing.id },
      data: { publishStatus: 'ARCHIVED', deletedAt: now },
    });
  });
}

export async function registerOwnerCatalogRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  options: { jwtSecret?: string; requireAdminAuth?: boolean } = {}
) {
  const ensureOwnerAccess = (request: Parameters<typeof requireAdminUser>[0]) => {
    if (options.requireAdminAuth && options.jwtSecret) {
      requireAdminUser(request, options.jwtSecret);
    }
  };

  app.get('/api/v1/owner/products', async (request) => {
    ensureOwnerAccess(request);
    const products = await prisma.product.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        category: true,
        makerworldRef: true,
        images: {
          orderBy: { sortOrder: 'asc' },
        },
        variants: {
          where: { deletedAt: null },
          select: {
            inStock: true,
            stockCount: true,
          },
        },
        _count: {
          select: { variants: true },
        },
      },
    });

    return {
      items: products.map((p) => {
        const readyImg =
          p.images.find((i) => i.cacheStatus === 'CACHED' && i.cdnUrl) ?? p.images[0];
        const filamentG = p.makerworldRef?.estimatedFilamentG
          ? Number(p.makerworldRef.estimatedFilamentG)
          : Math.max(5, Math.round(p.sellingPricePaise / 500));
        const inStock =
          p.isAvailable && (p.variants.length === 0 || p.variants.some((v) => v.inStock));
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          categoryName: p.category.name,
          priceInr: Math.round(p.sellingPricePaise / 100),
          mrpInr: Math.round(p.mrpPaise / 100),
          discountPercent: p.discountPercent,
          isAutoPriced: p.isAutoPriced,
          isAvailable: p.isAvailable,
          inStock,
          stockCount: !p.isAvailable
            ? 0
            : p.variants.length === 0
            ? 25
            : p.variants.reduce((sum, v) => sum + (v.inStock ? v.stockCount : 0), 0),
          ratingAvg: p.reviewCount > 0 ? Number(p.ratingAvg) : 0,
          reviewCount: p.reviewCount,
          weightGrams: Math.round(filamentG),
          publishStatus: p.publishStatus,
          needsSpecReview: p.needsSpecReview,
          variantsCount: p._count.variants,
          thumbnailUrl: readyImg?.cdnUrl ?? readyImg?.sourceUrl ?? null,
          makerworldModelId: p.makerworldRef?.makerworldModelId ?? null,
          makerworldUrl: p.makerworldRef?.makerworldUrl ?? null,
          providerSource: p.makerworldRef?.providerSource ?? 'studio',
          creatorName: p.makerworldRef?.creatorName ?? null,
          licenseType: p.makerworldRef?.licenseType ?? null,
          syncStatus: p.makerworldRef?.syncStatus ?? null,
          printFileName: p.printFileName ?? null,
          printFileUrl: p.printFileUrl ?? null,
          hasLocalPrintFile: Boolean(p.printFileStorageKey),
        };
      }),
    };
  });

  app.post('/api/v1/owner/products/:id/remove', async (request) => {
    ensureOwnerAccess(request);
    const { id } = targetParamSchema.parse(request.params);
    const updated = await archiveProductForOwner(prisma, id);
    invalidateAllCatalogCaches();
    return {
      removed: true,
      product: {
        id: updated.id,
        slug: updated.slug,
        publishStatus: updated.publishStatus,
      },
    };
  });

  app.delete('/api/v1/owner/products/:id', async (request) => {
    ensureOwnerAccess(request);
    const { id } = targetParamSchema.parse(request.params);
    const updated = await archiveProductForOwner(prisma, id);
    invalidateAllCatalogCaches();
    return {
      removed: true,
      product: {
        id: updated.id,
        slug: updated.slug,
        publishStatus: updated.publishStatus,
      },
    };
  });

  app.post('/api/v1/owner/products/:id/restore', async (request) => {
    ensureOwnerAccess(request);
    const { id } = targetParamSchema.parse(request.params);
    const existing = await findProductByIdOrSlug(prisma, id);
    if (!existing) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const canPublish = existing.images.length > 0 || !existing.makerworldRefId;

    const updated = await prisma.$transaction(async (tx) => {
      if (existing.makerworldRefId) {
        await tx.makerWorldModel.update({
          where: { id: existing.makerworldRefId },
          data: { syncStatus: 'ACTIVE', deletedAt: null },
        });
      }

      return tx.product.update({
        where: { id: existing.id },
        data: { publishStatus: canPublish ? 'PUBLISHED' : 'PENDING_REVIEW', deletedAt: null },
      });
    });

    invalidateAllCatalogCaches();
    return {
      restored: true,
      product: {
        id: updated.id,
        slug: updated.slug,
        publishStatus: updated.publishStatus,
      },
    };
  });
}
