import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import {
  attachLicensedAssetImage,
  attachStudioPhotograph,
  verifyMakerWorldImageRights,
} from '../services/imageAcquisitionService.js';
import { enforceAdminAccess } from '../utils/auth.js';

const studioUploadSchema = z.object({
  target: z.string().min(1),
  fileName: z.string().min(1).max(200),
  contentType: z.enum(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']).optional(),
  dataBase64: z.string().min(16),
  photographerNote: z.string().max(400).optional(),
  setPrimary: z.boolean().optional().default(true),
  publishIfVerified: z.boolean().optional().default(false),
});

const verifyMakerWorldSchema = z.object({
  target: z.string().min(1),
  imageId: z.string().uuid().optional(),
  independentPhotoVerification: z.literal(true),
  evidenceNote: z.string().min(15).max(500),
  publishIfVerified: z.boolean().optional().default(false),
});

const licensedAssetSchema = z.object({
  target: z.string().min(1),
  sourceUrl: z.string().url(),
  licenseName: z.string().min(2).max(160),
  permissionEvidence: z.string().min(10).max(500),
  dataBase64: z.string().min(16).optional(),
  declaredMimeType: z.string().optional(),
  setPrimary: z.boolean().optional().default(false),
  publishIfVerified: z.boolean().optional().default(false),
});

function decodeBase64Payload(input: string): Buffer {
  const stripped = input.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  return Buffer.from(stripped, 'base64');
}

export async function registerMediaAcquisitionRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  env?: AppEnv
) {
  const ensureAdmin = (request: Parameters<typeof enforceAdminAccess>[0]) => {
    if (env) {
      enforceAdminAccess(request, env);
    } else {
      enforceAdminAccess(request, {
        NODE_ENV: process.env.NODE_ENV === 'test' ? 'test' : 'production',
        REQUIRE_ADMIN_AUTH: true,
        AUTH_SECRET: process.env.AUTH_SECRET ?? '',
        AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET ?? '',
      });
    }
  };

  app.get('/api/v1/catalog/media/products', async (request) => {
    ensureAdmin(request);
    const products = await prisma.product.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        category: true,
        makerworldRef: {
          select: {
            makerworldModelId: true,
            makerworldUrl: true,
            licenseType: true,
            commercialVerificationStatus: true,
            imageRightsStatus: true,
          },
        },
        images: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    return {
      items: products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        category: p.category.name,
        publishStatus: p.publishStatus,
        imageRightsStatus: p.imageRightsStatus,
        descriptionSource: p.descriptionSource,
        makerworld: p.makerworldRef,
        images: p.images.map((img) => ({
          id: img.id,
          sourceUrl: img.sourceUrl,
          cdnUrl: img.cdnUrl,
          cacheStatus: img.cacheStatus,
          rightsStatus: img.rightsStatus,
          sourceType: img.sourceType,
          rightsNote: img.rightsNote,
          isPrimary: img.isPrimary,
        })),
      })),
    };
  });

  app.post(
    '/api/v1/catalog/media/studio-upload',
    { bodyLimit: 15 * 1024 * 1024 },
    async (request, reply) => {
      ensureAdmin(request);
      const body = studioUploadSchema.parse(request.body);
      const buffer = decodeBase64Payload(body.dataBase64);

      const result = await attachStudioPhotograph({
        prisma,
        target: body.target,
        buffer,
        declaredMimeType: body.contentType,
        fileName: body.fileName,
        photographerNote: body.photographerNote,
        setPrimary: body.setPrimary,
        publishIfVerified: body.publishIfVerified,
      });

      return reply.status(201).send({
        image: result.image,
        validated: result.validated,
        product: {
          id: result.product.id,
          slug: result.product.slug,
          publishStatus: result.product.publishStatus,
          imageRightsStatus: result.product.imageRightsStatus,
        },
      });
    }
  );

  app.post('/api/v1/catalog/media/verify-makerworld', async (request) => {
    ensureAdmin(request);
    const body = verifyMakerWorldSchema.parse(request.body);

    const result = await verifyMakerWorldImageRights({
      prisma,
      target: body.target,
      imageId: body.imageId,
      independentPhotoVerification: body.independentPhotoVerification,
      evidenceNote: body.evidenceNote,
      publishIfVerified: body.publishIfVerified,
    });

    return {
      images: result.images,
      product: {
        id: result.product.id,
        slug: result.product.slug,
        publishStatus: result.product.publishStatus,
        imageRightsStatus: result.product.imageRightsStatus,
      },
    };
  });

  app.post(
    '/api/v1/catalog/media/licensed-asset',
    { bodyLimit: 15 * 1024 * 1024 },
    async (request, reply) => {
      ensureAdmin(request);
      const body = licensedAssetSchema.parse(request.body);
      const buffer = body.dataBase64 ? decodeBase64Payload(body.dataBase64) : undefined;

      const result = await attachLicensedAssetImage({
        prisma,
        target: body.target,
        sourceUrl: body.sourceUrl,
        licenseName: body.licenseName,
        permissionEvidence: body.permissionEvidence,
        buffer,
        declaredMimeType: body.declaredMimeType,
        setPrimary: body.setPrimary,
        publishIfVerified: body.publishIfVerified,
      });

      return reply.status(201).send({
        image: result.image,
        validated: result.validated,
        product: {
          id: result.product.id,
          slug: result.product.slug,
          publishStatus: result.product.publishStatus,
          imageRightsStatus: result.product.imageRightsStatus,
        },
      });
    }
  );
}
