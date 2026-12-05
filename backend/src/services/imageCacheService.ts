import fs from 'node:fs/promises';
import path from 'node:path';
import type { MediaRightsStatus, PrismaClient } from '@prisma/client';
import type { IMakerWorldProvider } from '../integrations/makerworld/types.js';
import { MAX_IMAGE_BYTES, validateImageBuffer } from '../utils/imageValidator.js';
import { isSafeExternalHttpUrl } from './pipelineGuard.js';

const STORAGE_DIR = path.resolve(process.cwd(), 'storage', 'images');

function extFromContentType(contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  return 'jpg';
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

  const uniqueUrls = [...new Set(imageUrls)].slice(0, 4);
  let recorded = 0;
  let cachedCount = 0;

  for (let idx = 0; idx < uniqueUrls.length; idx++) {
    const sourceUrl = uniqueUrls[idx];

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
      continue;
    }

    if (record.cacheStatus === 'CACHED' && record.cachedStorageKey) {
      cachedCount++;
      continue;
    }

    try {
      if (!isSafeExternalHttpUrl(sourceUrl)) {
        throw new Error(`Blocked unsafe or private-network image URL: ${sourceUrl}`);
      }

      let buffer: Buffer | null = null;
      let contentType = 'image/jpeg';

      // Try direct CDN fetch first with SSRF + timeout + size protection; fall back to provider proxy if needed
      try {
        const directRes = await fetch(sourceUrl, {
          signal: AbortSignal.timeout(15_000),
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

      // Validate binary magic bytes directly (MakerWorld CDN headers can mismatch creator file extensions)
      const validated = validateImageBuffer(buffer);
      const storageKey = `${record.id}.${validated.extension || extFromContentType(contentType)}`;
      await fs.writeFile(path.join(STORAGE_DIR, storageKey), buffer);

      await prisma.productImage.update({
        where: { id: record.id },
        data: {
          cachedStorageKey: storageKey,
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
  }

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
      rightsNote: 'Original studio photograph created by Print Zilla.',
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
