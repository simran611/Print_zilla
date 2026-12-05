import fs from 'node:fs/promises';
import path from 'node:path';
import type { MediaRightsStatus, PrismaClient } from '@prisma/client';
import { AppError } from '../middleware/errorHandler.js';
import { validateImageBuffer } from '../utils/imageValidator.js';
import { getImageStorageDir } from './imageCacheService.js';

export { MAX_IMAGE_BYTES, validateImageBuffer, type ValidatedImageInfo } from '../utils/imageValidator.js';

async function resolveTargetProduct(prisma: PrismaClient, target: string) {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target);

  const product = await prisma.product.findFirst({
    where: isUuid
      ? { id: target }
      : {
          OR: [
            { slug: target },
            { makerworldRef: { makerworldModelId: target } },
          ],
        },
    include: {
      makerworldRef: true,
      images: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!product) {
    throw new AppError(`Target product "${target}" not found`, 404, 'PRODUCT_NOT_FOUND');
  }

  return product;
}

async function saveValidatedImageToDisk(params: {
  prisma: PrismaClient;
  productId: string;
  buffer: Buffer;
  declaredMimeType?: string;
  sourceUrl: string;
  sourceType: 'STUDIO' | 'MAKERWORLD' | 'APPROVED_ASSET';
  rightsStatus: MediaRightsStatus;
  rightsNote: string;
  setPrimary?: boolean;
}) {
  const validated = validateImageBuffer(params.buffer, params.declaredMimeType);
  const storageDir = getImageStorageDir();
  await fs.mkdir(storageDir, { recursive: true });

  const maxSort = await params.prisma.productImage.aggregate({
    where: { productId: params.productId },
    _max: { sortOrder: true },
  });

  if (params.setPrimary) {
    await params.prisma.productImage.updateMany({
      where: { productId: params.productId },
      data: { isPrimary: false },
    });
  }

  const nextSort = params.setPrimary ? 0 : (maxSort._max.sortOrder ?? -1) + 1;

  const created = await params.prisma.productImage.create({
    data: {
      productId: params.productId,
      sourceUrl: params.sourceUrl,
      sortOrder: nextSort,
      isPrimary: Boolean(params.setPrimary) || nextSort === 0,
      cacheStatus: 'PENDING',
      rightsStatus: params.rightsStatus,
      sourceType: params.sourceType,
      rightsNote: params.rightsNote,
    },
  });

  const storageKey = `${created.id}.${validated.extension}`;
  await fs.writeFile(path.join(storageDir, storageKey), params.buffer);

  const updated = await params.prisma.productImage.update({
    where: { id: created.id },
    data: {
      cachedStorageKey: storageKey,
      cdnUrl: `/api/v1/media/${created.id}`,
      cacheStatus: 'CACHED',
    },
  });

  return { image: updated, validated };
}

async function recomputeProductMediaAndPublishState(params: {
  prisma: PrismaClient;
  productId: string;
  publishIfVerified: boolean;
}) {
  const product = await params.prisma.product.findUniqueOrThrow({
    where: { id: params.productId },
    include: {
      makerworldRef: true,
      images: true,
    },
  });

  const hasStudio = product.images.some((i) => i.rightsStatus === 'STUDIO_CREATED');
  const hasVerified = product.images.some((i) => i.rightsStatus === 'VERIFIED');
  const imageRightsStatus: MediaRightsStatus = hasStudio
    ? 'STUDIO_CREATED'
    : hasVerified
    ? 'VERIFIED'
    : 'PENDING_REVIEW';

  const commercialVerified =
    !product.makerworldRef ||
    (product.makerworldRef.commercialVerificationStatus === 'VERIFIED' &&
      product.makerworldRef.syncStatus === 'ACTIVE');

  let publishStatus = product.publishStatus;
  if (
    params.publishIfVerified &&
    commercialVerified &&
    (imageRightsStatus === 'STUDIO_CREATED' || imageRightsStatus === 'VERIFIED') &&
    product.publishStatus !== 'ARCHIVED'
  ) {
    publishStatus = 'PUBLISHED';
  }

  const updatedProduct = await params.prisma.product.update({
    where: { id: product.id },
    data: {
      imageRightsStatus,
      publishStatus,
    },
  });

  if (product.makerworldRefId) {
    await params.prisma.makerWorldModel.update({
      where: { id: product.makerworldRefId },
      data: { imageRightsStatus },
    });
  }

  return updatedProduct;
}

/**
 * Source B: Attach an original Print Zilla studio photograph to an existing product.
 * Validates file signature, MIME type, size, and pixel dimensions, stores locally,
 * and enforces the commercial verification gate before allowing publishing.
 */
export async function attachStudioPhotograph(params: {
  prisma: PrismaClient;
  target: string;
  buffer: Buffer;
  declaredMimeType?: string;
  fileName: string;
  photographerNote?: string;
  setPrimary?: boolean;
  publishIfVerified?: boolean;
}) {
  const product = await resolveTargetProduct(params.prisma, params.target);
  const cleanFileName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

  const { image, validated } = await saveValidatedImageToDisk({
    prisma: params.prisma,
    productId: product.id,
    buffer: params.buffer,
    declaredMimeType: params.declaredMimeType,
    sourceUrl: `studio://${cleanFileName}`,
    sourceType: 'STUDIO',
    rightsStatus: 'STUDIO_CREATED',
    rightsNote:
      params.photographerNote?.trim() ||
      `Original Print Zilla studio photograph (${cleanFileName}).`,
    setPrimary: params.setPrimary ?? true,
  });

  const updatedProduct = await recomputeProductMediaAndPublishState({
    prisma: params.prisma,
    productId: product.id,
    publishIfVerified: Boolean(params.publishIfVerified),
  });

  return { image, validated, product: updatedProduct };
}

/**
 * Source A: Verify independent reuse rights for a MakerWorld photo record and
 * cache/validate the image bytes locally before serving.
 */
export async function verifyMakerWorldImageRights(params: {
  prisma: PrismaClient;
  target: string;
  imageId?: string;
  evidenceNote: string;
  independentPhotoVerification: boolean;
  publishIfVerified?: boolean;
}) {
  if (!params.independentPhotoVerification || params.evidenceNote.trim().length < 15) {
    throw new AppError(
      'Independent MakerWorld photo reuse verification requires explicit evidence (at least 15 characters) separate from 3D model printing rights.',
      400,
      'INDEPENDENT_IMAGE_EVIDENCE_REQUIRED'
    );
  }

  const product = await resolveTargetProduct(params.prisma, params.target);
  const candidateImages = params.imageId
    ? product.images.filter((i) => i.id === params.imageId)
    : product.images.filter((i) => i.sourceType === 'MAKERWORLD');

  if (candidateImages.length === 0) {
    throw new AppError(
      'No MakerWorld image records found for target product.',
      404,
      'MAKERWORLD_IMAGE_NOT_FOUND'
    );
  }

  const storageDir = getImageStorageDir();
  await fs.mkdir(storageDir, { recursive: true });
  const updatedImages = [];

  for (const img of candidateImages) {
    let buffer: Buffer;
    let declaredMime: string | undefined;

    if (img.cachedStorageKey) {
      const diskPath = path.join(storageDir, img.cachedStorageKey);
      buffer = await fs.readFile(diskPath).catch(() => Buffer.alloc(0));
    } else {
      buffer = Buffer.alloc(0);
    }

    if (buffer.byteLength === 0) {
      const res = await fetch(img.sourceUrl);
      if (!res.ok) {
        throw new AppError(
          `Failed to download MakerWorld source image (HTTP ${res.status})`,
          502,
          'IMAGE_FETCH_FAILED'
        );
      }
      buffer = Buffer.from(await res.arrayBuffer());
      declaredMime = res.headers.get('content-type') ?? undefined;
    }

    const validated = validateImageBuffer(buffer, declaredMime);
    const storageKey = img.cachedStorageKey || `${img.id}.${validated.extension}`;
    await fs.writeFile(path.join(storageDir, storageKey), buffer);

    const updated = await params.prisma.productImage.update({
      where: { id: img.id },
      data: {
        cachedStorageKey: storageKey,
        cdnUrl: `/api/v1/media/${img.id}`,
        cacheStatus: 'CACHED',
        rightsStatus: 'VERIFIED',
        rightsNote: `MakerWorld image reuse independently verified: ${params.evidenceNote.trim()}`,
      },
    });
    updatedImages.push(updated);
  }

  const updatedProduct = await recomputeProductMediaAndPublishState({
    prisma: params.prisma,
    productId: product.id,
    publishIfVerified: Boolean(params.publishIfVerified),
  });

  return { images: updatedImages, product: updatedProduct };
}

/**
 * Source C: Attach an independently licensed external image (e.g. Unsplash, Pexels,
 * Wikimedia, or commissioned asset) with explicit license & permission evidence.
 */
export async function attachLicensedAssetImage(params: {
  prisma: PrismaClient;
  target: string;
  sourceUrl: string;
  licenseName: string;
  permissionEvidence: string;
  buffer?: Buffer;
  declaredMimeType?: string;
  setPrimary?: boolean;
  publishIfVerified?: boolean;
}) {
  if (!/^https?:\/\/.+/i.test(params.sourceUrl.trim())) {
    throw new AppError('Valid http(s) sourceUrl is required for licensed assets.', 400, 'INVALID_SOURCE_URL');
  }
  if (params.licenseName.trim().length < 2 || params.permissionEvidence.trim().length < 10) {
    throw new AppError(
      'Both licenseName and permissionEvidence (min 10 chars) are required for licensed images.',
      400,
      'LICENSE_EVIDENCE_REQUIRED'
    );
  }

  const product = await resolveTargetProduct(params.prisma, params.target);
  let buffer = params.buffer;
  let declaredMimeType = params.declaredMimeType;

  if (!buffer) {
    const res = await fetch(params.sourceUrl.trim());
    if (!res.ok) {
      throw new AppError(
        `Failed to fetch licensed image from sourceUrl (HTTP ${res.status})`,
        502,
        'IMAGE_FETCH_FAILED'
      );
    }
    buffer = Buffer.from(await res.arrayBuffer());
    declaredMimeType = res.headers.get('content-type') ?? undefined;
  }

  const { image, validated } = await saveValidatedImageToDisk({
    prisma: params.prisma,
    productId: product.id,
    buffer,
    declaredMimeType,
    sourceUrl: params.sourceUrl.trim(),
    sourceType: 'APPROVED_ASSET',
    rightsStatus: 'VERIFIED',
    rightsNote: `Licensed asset (${params.licenseName.trim()}): ${params.permissionEvidence.trim()}`,
    setPrimary: params.setPrimary ?? false,
  });

  const updatedProduct = await recomputeProductMediaAndPublishState({
    prisma: params.prisma,
    productId: product.id,
    publishIfVerified: Boolean(params.publishIfVerified),
  });

  return { image, validated, product: updatedProduct };
}
