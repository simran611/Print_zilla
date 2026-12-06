import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import type { IMakerWorldProvider, MakerWorldDesignMetadata } from '../src/integrations/makerworld/types.js';
import { runMakerWorldSync } from '../src/services/catalogSyncService.js';
import { MAX_IMAGE_BYTES, validateImageBuffer } from '../src/services/imageAcquisitionService.js';
import { getImageStorageDir } from '../src/services/imageCacheService.js';

const TEST_IDS = ['test-acq-verified-1', 'test-acq-uncertain-2'];

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0e8AAAAASUVORK5CYII=',
  'base64'
);

function createStubProvider(): IMakerWorldProvider {
  const models: MakerWorldDesignMetadata[] = [
    {
      providerSource: 'fetchlayer',
      makerworldModelId: 'test-acq-verified-1',
      makerworldUrl: 'https://makerworld.com/en/models/test-acq-verified-1',
      title: 'Studio Hex Caddy',
      description: 'Original creator text',
      creatorName: 'StudioCreator',
      creatorUrl: 'https://makerworld.com/en/@StudioCreator',
      categories: ['Desk'],
      tags: ['desk', 'organizer'],
      imageUrls: ['https://example.com/mw-photo-1.png'],
      licenseType: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      originalsCount: 0,
      hasContest: false,
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 600,
      likesCount: 120,
      printsCount: 40,
      ratingAvg: 4.8,
      printProfiles: [
        {
          profileId: 'p-1',
          title: '0.2mm',
          estimatedFilamentGrams: 125,
          estimatedPrintTimeMinutes: 210,
          needsAms: false,
          filamentColors: ['Black'],
        },
      ],
      providerNotes: [],
      rawPayload: { test: true },
    },
    {
      providerSource: 'fetchlayer',
      makerworldModelId: 'test-acq-uncertain-2',
      makerworldUrl: 'https://makerworld.com/en/models/test-acq-uncertain-2',
      title: 'ShareAlike Puzzle Box',
      creatorName: 'ShareMaker',
      categories: ['Toys'],
      tags: ['puzzle'],
      imageUrls: [],
      licenseType: 'BY-SA',
      originalsCount: 0,
      hasContest: false,
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 200,
      likesCount: 40,
      printsCount: 10,
      ratingAvg: 4.5,
      printProfiles: [],
      providerNotes: [],
      rawPayload: { test: true },
    },
  ];

  return {
    providerName: 'fetchlayer',
    async searchModels() {
      return { items: models, hasMore: false, providerNotes: [], creditsOrRequestsUsed: 1 };
    },
    async getModelById(id: string) {
      return {
        model: models.find((m) => m.makerworldModelId === id) ?? null,
        creditsOrRequestsUsed: 1,
      };
    },
    async getCategories() {
      return [];
    },
  };
}

describe('Image Acquisition Validation, Multi-Source API & Gallery', () => {
  const prisma = getPrismaClient(process.env.DATABASE_URL);
  const createdSyncLogIds: string[] = [];
  const createdFiles: string[] = [];

  afterAll(async () => {
    const mws = await prisma.makerWorldModel.findMany({
      where: { makerworldModelId: { in: TEST_IDS } },
      include: { product: { include: { images: true } } },
    });
    for (const mw of mws) {
      for (const img of mw.product?.images ?? []) {
        if (img.cachedStorageKey) {
          createdFiles.push(img.cachedStorageKey);
        }
      }
    }
    const mwIds = mws.map((m) => m.id);
    if (mwIds.length > 0) {
      await prisma.product.deleteMany({ where: { makerworldRefId: { in: mwIds } } });
      await prisma.makerWorldModel.deleteMany({ where: { id: { in: mwIds } } });
    }
    if (createdSyncLogIds.length > 0) {
      await prisma.catalogSyncLog.deleteMany({ where: { id: { in: createdSyncLogIds } } });
    }
    for (const f of createdFiles) {
      await fs.unlink(path.join(getImageStorageDir(), f)).catch(() => {});
    }
    await disconnectPrisma();
  });

  it('validates binary image signatures, dimensions, size, and MIME consistency', async () => {
    const pngInfo = validateImageBuffer(TINY_PNG, 'image/png');
    expect(pngInfo.mimeType).toBe('image/png');
    expect(pngInfo.width).toBe(1);
    expect(pngInfo.height).toBe(1);

    const realStudioJpg = await fs.readFile(
      path.resolve(process.cwd(), '..', 'public', 'images', 'products', 'desk-organizer.jpg')
    );
    const jpgInfo = validateImageBuffer(realStudioJpg, 'image/jpeg');
    expect(jpgInfo.mimeType).toBe('image/jpeg');
    expect(jpgInfo.width).toBeGreaterThan(100);
    expect(jpgInfo.height).toBeGreaterThan(100);

    expect(() =>
      validateImageBuffer(Buffer.from('<html><body>Not an image</body></html>'))
    ).toThrow(/Unsupported or corrupt image file/i);

    expect(() => validateImageBuffer(TINY_PNG, 'image/jpeg')).toThrow(/does not match/i);

    const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0);
    expect(() => validateImageBuffer(oversized)).toThrow(/exceeds maximum/i);
  });

  it('supports studio upload, licensed asset attachment, and MakerWorld image verification while enforcing commercial gates', async () => {
    const sync = await runMakerWorldSync({
      prisma,
      provider: createStubProvider(),
      options: { query: 'studio hex', limit: 5, cacheImages: true },
    });
    createdSyncLogIds.push(sync.syncLogId);

    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL,
      REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6380',
    });
    const mockRedis = {
      status: 'ready',
      ping: async () => 'PONG',
      disconnect: () => {},
    } as unknown as Redis;

    const { app } = await buildApp({ env, prisma, redis: mockRedis, logger: false });

    const realStudioJpg = await fs.readFile(
      path.resolve(process.cwd(), '..', 'public', 'images', 'products', 'desk-organizer.jpg')
    );

    // 1) Source B: Upload real studio photograph to commercially verified model
    const studioRes = await app.inject({
      method: 'POST',
      url: '/api/v1/catalog/media/studio-upload',
      payload: {
        target: 'test-acq-verified-1',
        fileName: 'studio-desk-caddy.jpg',
        contentType: 'image/jpeg',
        dataBase64: realStudioJpg.toString('base64'),
        photographerNote: 'Shot in Print Zilla Studio booth',
        setPrimary: true,
        publishIfVerified: true,
      },
    });
    expect(studioRes.statusCode).toBe(201);
    const studioBody = studioRes.json();
    expect(studioBody.product.publishStatus).toBe('PUBLISHED');
    expect(studioBody.product.imageRightsStatus).toBe('STUDIO_CREATED');
    expect(studioBody.image.rightsStatus).toBe('STUDIO_CREATED');
    expect(studioBody.image.sourceType).toBe('STUDIO');

    // 2) Source C: Attach second gallery image from approved licensed source
    const licensedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/catalog/media/licensed-asset',
      payload: {
        target: 'test-acq-verified-1',
        sourceUrl: 'https://example.com/licensed/detail-angle.png',
        licenseName: 'CC0 1.0 Universal',
        permissionEvidence: 'Commissioned studio detail texture licensed under CC0 1.0',
        dataBase64: TINY_PNG.toString('base64'),
        declaredMimeType: 'image/png',
        setPrimary: false,
        publishIfVerified: true,
      },
    });
    expect(licensedRes.statusCode).toBe(201);
    expect(licensedRes.json().image.sourceType).toBe('APPROVED_ASSET');
    expect(licensedRes.json().image.rightsStatus).toBe('VERIFIED');

    // Verify storefront gallery now returns BOTH approved images (still hiding unverified MakerWorld row)
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/products/${studioBody.product.slug}`,
    });
    expect(detailRes.statusCode).toBe(200);
    const detailBody = detailRes.json();
    expect(detailBody.product.images).toHaveLength(2);
    expect(detailBody.product.images[0]).toBe(studioBody.image.cdnUrl);

    // Fetch actual bytes from /api/v1/media/:id
    const mediaRes = await app.inject({
      method: 'GET',
      url: detailBody.product.images[0],
    });
    expect(mediaRes.statusCode).toBe(200);
    expect(mediaRes.headers['content-type']).toBe('image/jpeg');
    expect(mediaRes.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(mediaRes.rawPayload.byteLength).toBe(realStudioJpg.byteLength);

    // Ephemeral disk recovery test: delete cached licensed file on disk and verify /api/v1/media re-fetches & re-caches it
    const licensedImgId = licensedRes.json().image.id as string;
    const licensedStorageKey = licensedRes.json().image.cachedStorageKey as string;
    await fs.unlink(path.join(getImageStorageDir(), licensedStorageKey));

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(TINY_PNG, {
        status: 200,
        headers: {
          'content-type': 'image/png',
          'content-length': String(TINY_PNG.byteLength),
        },
      })
    );
    const recoveredMediaRes = await app.inject({
      method: 'GET',
      url: detailBody.product.images[1],
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(recoveredMediaRes.statusCode).toBe(200);
    expect(recoveredMediaRes.headers['content-type']).toBe('image/png');
    expect(recoveredMediaRes.rawPayload.byteLength).toBe(TINY_PNG.byteLength);
    await expect(
      fs.readFile(path.join(getImageStorageDir(), licensedStorageKey))
    ).resolves.toBeInstanceOf(Buffer);
    fetchSpy.mockRestore();
    void licensedImgId;

    // 3) Source A: Reject MakerWorld verification without sufficient independent evidence
    const badMwRes = await app.inject({
      method: 'POST',
      url: '/api/v1/catalog/media/verify-makerworld',
      payload: {
        target: 'test-acq-verified-1',
        independentPhotoVerification: true,
        evidenceNote: 'too short',
      },
    });
    expect(badMwRes.statusCode).toBe(400);

    // 4) Commercial Gate Enforcement: uploading studio photo to UNCERTAIN (BY-SA) model NEVER publishes it!
    const blockedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/catalog/media/studio-upload',
      payload: {
        target: 'test-acq-uncertain-2',
        fileName: 'puzzle-studio.png',
        contentType: 'image/png',
        dataBase64: TINY_PNG.toString('base64'),
        photographerNote: 'Studio shot for pending review product',
        publishIfVerified: true,
      },
    });
    expect(blockedRes.statusCode).toBe(201);
    expect(blockedRes.json().product.imageRightsStatus).toBe('STUDIO_CREATED');
    expect(blockedRes.json().product.publishStatus).toBe('PENDING_REVIEW');

    const shopCheck = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=ShareAlike',
    });
    expect(shopCheck.json().total).toBe(0);

    await app.close();
  });
});
