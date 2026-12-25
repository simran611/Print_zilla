import fs from 'node:fs/promises';
import path from 'node:path';
import type { MediaRightsStatus, PrismaClient } from '@prisma/client';
import type { IMakerWorldProvider } from '../integrations/makerworld/types.js';
import { MAX_IMAGE_BYTES, validateImageBuffer } from '../utils/imageValidator.js';
import { resolveStorageDir } from '../utils/storagePath.js';
import { isSafeExternalHttpUrl } from './pipelineGuard.js';

const STORAGE_DIR = resolveStorageDir('images');
const inFlightRecoveries = new Map<
  string,
  Promise<{ bytes: Buffer; mime: string; storageKey: string }>
>();

function extFromContentType(contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  return 'jpg';
}

export function mimeFromStorageKey(storageKey: string): string {
  const ext = path.extname(storageKey).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

async function downloadValidateAndStoreImage(params: {
  imageId: string;
  sourceUrl: string;
  provider?: IMakerWorldProvider;
}): Promise<{ bytes: Buffer; mime: string; storageKey: string }> {
  const { imageId, sourceUrl, provider } = params;
  if (!isSafeExternalHttpUrl(sourceUrl)) {
    throw new Error(`Blocked unsafe or private-network image URL: ${sourceUrl}`);
  }

  let buffer: Buffer | null = null;
  let contentType = 'image/jpeg';

  try {
    const directRes = await fetch(sourceUrl, {
      signal: AbortSignal.timeout(2_500),
      redirect: 'follow',
    });
    const declaredLength = Number(directRes.headers.get('content-length') ?? '0');
    if (directRes.ok && declaredLength <= MAX_IMAGE_BYTES) {
      buffer = Buffer.from(await directRes.arrayBuffer());
      contentType = directRes.headers.get('content-type') ?? 'image/jpeg';
    }
  } catch {
    // Ignore direct error and try provider fallback below
  }

  if (!buffer && provider?.downloadMedia && sourceUrl.includes('makerworld')) {
    const downloaded = await provider.downloadMedia(sourceUrl);
    buffer = downloaded.buffer;
    contentType = downloaded.contentType;
  }

  if (!buffer) {
    throw new Error(`Unable to fetch image from ${sourceUrl}`);
  }

  const validated = validateImageBuffer(buffer);
  const ext = validated.extension || extFromContentType(contentType);
  const storageKey = `${imageId}.${ext}`;
  await fs.mkdir(STORAGE_DIR, { recursive: true });
  await fs.writeFile(path.join(STORAGE_DIR, storageKey), buffer);

  return {
    bytes: buffer,
    mime: mimeFromStorageKey(storageKey),
    storageKey,
  };
}

/**
 * Re-fetches and re-caches an already verified ProductImage from its safe external sourceUrl
 * when local ephemeral disk storage (e.g. Render restart or DB migration restore) lacks the file.
 */
export async function recoverMissingProductImage(params: {
  prisma: PrismaClient;
  imageId: string;
  sourceUrl: string;
  provider?: IMakerWorldProvider;
}): Promise<{ bytes: Buffer; mime: string; storageKey: string }> {
  const existing = inFlightRecoveries.get(params.imageId);
  if (existing) {
    return existing;
  }

  const job = (async () => {
    const stored = await downloadValidateAndStoreImage({
      imageId: params.imageId,
      sourceUrl: params.sourceUrl,
      provider: params.provider,
    });

    await params.prisma.productImage.update({
      where: { id: params.imageId },
      data: {
        cachedStorageKey: stored.storageKey,
        cdnUrl: `/api/v1/media/${params.imageId}`,
        cacheStatus: 'CACHED',
      },
    });

    return stored;
  })().finally(() => {
    inFlightRecoveries.delete(params.imageId);
  });

  inFlightRecoveries.set(params.imageId, job);
  return job;
}

export function getImageStorageDir(): string {
  return STORAGE_DIR;
}

/**
 * Records image source references for a product. Third-party MakerWorld photos
 * are only downloaded, cached, and marked ready when reuse rights have been
 * explicitly verified (`VERIFIED` or `STUDIO_CREATED`).
 */
export async function cacheProductImages(params: {
  prisma: PrismaClient;
  productId: string;
  imageUrls: string[];
  provider?: IMakerWorldProvider;
  rightsStatus?: MediaRightsStatus;
  sourceType?: 'MAKERWORLD' | 'STUDIO' | 'APPROVED_ASSET';
  rightsNote?: string;
}): Promise<{ recorded: number; cachedCount: number }> {
  const {
    prisma,
    productId,
    imageUrls,
    provider,
    rightsStatus = 'PENDING_REVIEW',
    sourceType = 'MAKERWORLD',
    rightsNote,
  } = params;
  if (imageUrls.length === 0) return { recorded: 0, cachedCount: 0 };

  const canCacheBinary =
    rightsStatus === 'VERIFIED' ||
    rightsStatus === 'STUDIO_CREATED' ||
    rightsStatus === 'OWNER_APPROVED';

  if (canCacheBinary) {
    await fs.mkdir(STORAGE_DIR, { recursive: true });
  }

  const uniqueUrls = [...new Set(imageUrls)].slice(0, 2);
  let recorded = 0;
  let cachedCount = 0;

  await Promise.all(
    uniqueUrls.map(async (sourceUrl, idx) => {

    let record = await prisma.productImage.findFirst({
      where: { productId, sourceUrl },
    });

    if (!record) {
      record = await prisma.productImage.create({
        data: {
          productId,
          sourceUrl,
          sortOrder: idx,
          isPrimary: idx === 0,
          cacheStatus: 'PENDING',
          rightsStatus,
          sourceType,
          rightsNote:
            rightsNote ??
            (canCacheBinary
              ? 'Image reuse/studio ownership verified.'
              : 'Third-party source image awaiting independent reuse clearance; not cached or published.'),
        },
      });
    } else if (record.rightsStatus !== rightsStatus && record.sourceType === 'MAKERWORLD') {
      record = await prisma.productImage.update({
        where: { id: record.id },
        data: {
          rightsStatus,
          rightsNote:
            rightsNote ??
            (canCacheBinary
              ? 'Image reuse/studio ownership verified.'
              : 'Third-party source image awaiting independent reuse clearance; not published.'),
        },
      });
    }
    recorded++;

    if (!canCacheBinary) {
      return;
    }

    if (record.cacheStatus === 'CACHED' && record.cachedStorageKey) {
      cachedCount++;
      return;
    }

    const isServerlessRuntime = Boolean(
      process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
    );
    if (
      isServerlessRuntime &&
      isSafeExternalHttpUrl(sourceUrl) &&
      sourceUrl.toLowerCase().includes('makerworld')
    ) {
      await prisma.productImage.update({
        where: { id: record.id },
        data: {
          cachedStorageKey: `cdn-${record.id}`,
          cdnUrl: `/api/v1/media/${record.id}`,
          cacheStatus: 'CACHED',
          rightsStatus,
          sourceType,
          sortOrder: idx,
          isPrimary: idx === 0,
        },
      });
      cachedCount++;
      return;
    }

    try {
      const stored = await downloadValidateAndStoreImage({
        imageId: record.id,
        sourceUrl,
        provider,
      });

      await prisma.productImage.update({
        where: { id: record.id },
        data: {
          cachedStorageKey: stored.storageKey,
          cdnUrl: `/api/v1/media/${record.id}`,
          cacheStatus: 'CACHED',
          rightsStatus,
          sourceType,
          sortOrder: idx,
          isPrimary: idx === 0,
        },
      });
      cachedCount++;
    } catch {
      await prisma.productImage.update({
        where: { id: record.id },
        data: {
          cacheStatus: 'FAILED',
        },
      });
    }
  })
  );

  return { recorded, cachedCount };
}

/**
 * Associates Print Zilla's own studio photography or independently licensed
 * local/remote image files with a product and marks image rights as ready.
 */
export async function attachStudioProductImage(params: {
  prisma: PrismaClient;
  productId: string;
  localFileBuffer: Buffer;
  contentType: string;
  sourceLabel: string;
  sortOrder?: number;
  isPrimary?: boolean;
}): Promise<string> {
  const {
    prisma,
    productId,
    localFileBuffer,
    contentType,
    sourceLabel,
    sortOrder = 0,
    isPrimary = true,
  } = params;

  await fs.mkdir(STORAGE_DIR, { recursive: true });

  const record = await prisma.productImage.create({
    data: {
      productId,
      sourceUrl: sourceLabel,
      sortOrder,
      isPrimary,
      cacheStatus: 'PENDING',
      rightsStatus: 'STUDIO_CREATED',
      sourceType: 'STUDIO',
      rightsNote: 'Original studio photograph created by Printora.',
    },
  });

  const ext = extFromContentType(contentType);
  const storageKey = `${record.id}.${ext}`;
  await fs.writeFile(path.join(STORAGE_DIR, storageKey), localFileBuffer);

  await prisma.productImage.update({
    where: { id: record.id },
    data: {
      cachedStorageKey: storageKey,
      cdnUrl: `/api/v1/media/${record.id}`,
      cacheStatus: 'CACHED',
    },
  });

  await prisma.product.update({
    where: { id: productId },
    data: { imageRightsStatus: 'STUDIO_CREATED' },
  });

  return record.id;
}
