import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import type {
  IMakerWorldProvider,
  MakerWorldDesignMetadata,
} from '../src/integrations/makerworld/types.js';
import { runMakerWorldSync } from '../src/services/catalogSyncService.js';
import { attachStudioProductImage, getImageStorageDir } from '../src/services/imageCacheService.js';

const TEST_MODEL_IDS = [
  'test-mw-studio-ready-1',
  'test-mw-unverified-img-2',
  'test-mw-prohibited-3',
  'test-mw-remix-4',
];

function createStubProvider(): IMakerWorldProvider {
  const models: MakerWorldDesignMetadata[] = [
    {
      providerSource: 'fetchlayer',
      makerworldModelId: 'test-mw-studio-ready-1',
      makerworldUrl: 'https://makerworld.com/en/models/test-mw-studio-ready-1',
      title: 'Minimalist Voronoi Cable Tray',
      description: '<p>Creator MakerWorld promo text that should NOT be copied.</p>',
      creatorName: 'CleanMaker',
      creatorUrl: 'https://makerworld.com/en/@CleanMaker',
      categories: ['Office', 'Desk'],
      tags: ['desk', 'organizer'],
      imageUrls: ['https://example.com/voronoi-tray.jpg'],
      imageCandidates: [
        {
          url: 'https://example.com/voronoi-tray.jpg',
          sourceScope: 'model_gallery',
          isRealLifePhoto: false,
        },
      ],
      licenseType: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      originalsCount: 0,
      hasContest: false,
      imageRightsVerified: false,
      descriptionRightsVerified: false,
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 950,
      likesCount: 220,
      printsCount: 130,
      ratingAvg: 4.9,
      printProfiles: [
        {
          profileId: 'prof-101',
          title: '0.2mm Standard',
          estimatedFilamentGrams: 110,
          estimatedPrintTimeMinutes: 185,
          needsAms: false,
          filamentColors: ['Black'],
        },
      ],
      providerNotes: [],
      rawPayload: { test: true },
    },
    {
      providerSource: 'fetchlayer',
      makerworldModelId: 'test-mw-unverified-img-2',
      makerworldUrl: 'https://makerworld.com/en/models/test-mw-unverified-img-2',
      title: 'Hex Pen Stand',
      description: 'Creator text only.',
      creatorName: 'MakerTwo',
      categories: ['Desk'],
      tags: ['pen', 'holder'],
      imageUrls: ['https://example.com/unverified-photo.jpg'],
      licenseType: 'CC0',
      originalsCount: 0,
      hasContest: false,
      imageRightsVerified: false,
      descriptionRightsVerified: false,
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 300,
      likesCount: 60,
      printsCount: 25,
      ratingAvg: 4.7,
      printProfiles: [],
      providerNotes: [],
      rawPayload: { test: true },
    },
    {
      providerSource: 'fetchlayer',
      makerworldModelId: 'test-mw-prohibited-3',
      makerworldUrl: 'https://makerworld.com/en/models/test-mw-prohibited-3',
      title: 'Non Commercial Dragon',
      creatorName: 'CreatorThree',
      categories: ['Art'],
      tags: ['dragon'],
      imageUrls: [],
      licenseType: 'Standard Digital File License',
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 100,
      likesCount: 10,
      printsCount: 5,
      ratingAvg: 4.5,
      printProfiles: [],
      providerNotes: [],
      rawPayload: { test: true },
    },
    {
      providerSource: 'fetchlayer',
      makerworldModelId: 'test-mw-remix-4',
      makerworldUrl: 'https://makerworld.com/en/models/test-mw-remix-4',
      title: 'Remixed Desk Organizer',
      creatorName: 'RemixMaker',
      categories: ['Desk'],
      tags: ['organizer'],
      imageUrls: [],
      licenseType: 'CC0',
      originalsCount: 1,
      hasContest: false,
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 200,
      likesCount: 30,
      printsCount: 15,
      ratingAvg: 4.6,
      printProfiles: [],
      providerNotes: [],
      rawPayload: { test: true },
    },
  ];

  return {
    providerName: 'fetchlayer',
    async searchModels() {
      return {
        items: models,
        hasMore: false,
        providerNotes: [],
        creditsOrRequestsUsed: 1,
      };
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

describe('Real PostgreSQL Sync, Media Rights Gate, Attribution & Storefront API', () => {
  const prisma = getPrismaClient(process.env.DATABASE_URL);
  const createdSyncLogIds: string[] = [];
  const createdStudioFiles: string[] = [];

  afterAll(async () => {
    const mwRows = await prisma.makerWorldModel.findMany({
      where: { makerworldModelId: { in: TEST_MODEL_IDS } },
      select: { id: true },
    });
    const mwIds = mwRows.map((m) => m.id);
    if (mwIds.length > 0) {
      await prisma.product.deleteMany({
        where: { makerworldRefId: { in: mwIds } },
      });
      await prisma.makerWorldModel.deleteMany({
        where: { id: { in: mwIds } },
      });
    }
    if (createdSyncLogIds.length > 0) {
      await prisma.catalogSyncLog.deleteMany({
        where: { id: { in: createdSyncLogIds } },
      });
    }
    for (const file of createdStudioFiles) {
      await fs.unlink(path.join(getImageStorageDir(), file)).catch(() => {});
    }
    await disconnectPrisma();
  });

  it('holds products without verified images/descriptions, serves only studio/verified media with CORP headers, and exposes full CC BY attribution', async () => {
    const provider = createStubProvider();

    // Run 1: Import without verified media rights -> NONE auto-published, unverified photos NOT cached
    const summary1 = await runMakerWorldSync({
      prisma,
      provider,
      options: { query: 'test', limit: 5, cacheImages: true },
    });
    createdSyncLogIds.push(summary1.syncLogId);

    expect(summary1.modelsFetched).toBe(4);
    expect(summary1.modelsPublished).toBe(0);
    expect(summary1.modelsSkippedLicense).toBe(1);
    expect(summary1.modelsHeldForReview).toBe(3);

    // Check unverified MakerWorld image was NOT cached and description is generated original copy
    const voronoiProduct = await prisma.product.findFirstOrThrow({
      where: { makerworldRef: { makerworldModelId: 'test-mw-studio-ready-1' } },
      include: { images: true },
    });
    expect(voronoiProduct.publishStatus).toBe('PENDING_REVIEW');
    expect(voronoiProduct.descriptionSource).toBe('GENERATED_ORIGINAL');
    expect(voronoiProduct.description).not.toContain('Creator MakerWorld promo text');
    expect(voronoiProduct.images[0].rightsStatus).toBe('PENDING_REVIEW');
    expect(voronoiProduct.images[0].cacheStatus).toBe('PENDING');

    const unverifiedMediaId = voronoiProduct.images[0].id;

    // Attach an original Print Zilla studio photo to the CC BY 4.0 design, then re-sync
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0e8AAAAASUVORK5CYII=',
      'base64'
    );
    const studioImageId = await attachStudioProductImage({
      prisma,
      productId: voronoiProduct.id,
      localFileBuffer: tinyPng,
      contentType: 'image/png',
      sourceLabel: 'studio://voronoi-cable-tray.png',
    });
    const studioRecord = await prisma.productImage.findUniqueOrThrow({
      where: { id: studioImageId },
    });
    if (studioRecord.cachedStorageKey) {
      createdStudioFiles.push(studioRecord.cachedStorageKey);
    }

    // Run 2: Deduplicate + auto-publish ONLY the model with verified commercial license AND studio photo
    const summary2 = await runMakerWorldSync({
      prisma,
      provider,
      options: { query: 'test', limit: 5, cacheImages: false },
    });
    createdSyncLogIds.push(summary2.syncLogId);

    expect(summary2.modelsCreated).toBe(0);
    expect(summary2.modelsUpdated).toBe(4);
    expect(summary2.modelsPublished).toBe(1);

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

    // Published CC BY 4.0 product exposes ONLY studio image and full attribution
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/products/${voronoiProduct.slug}`,
    });
    expect(detailRes.statusCode).toBe(200);
    const body = detailRes.json();
    expect(body.product.images).toEqual([`/api/v1/media/${studioImageId}`]);
    expect(body.product.attribution).toMatchObject({
      creatorName: 'CleanMaker',
      creatorUrl: 'https://makerworld.com/en/@CleanMaker',
      designTitle: 'Minimalist Voronoi Cable Tray',
      makerworldUrl: 'https://makerworld.com/en/models/test-mw-studio-ready-1',
      licenseType: 'CC BY 4.0',
      canonicalLicenseName: 'Creative Commons Attribution 4.0 International (CC BY 4.0)',
      licenseDeedUrl: 'https://creativecommons.org/licenses/by/4.0/',
      attributionRequired: true,
      isPhysicalPrint: true,
      modificationsMade: false,
    });

    // Unverified MakerWorld photo endpoint returns 403
    const blockedImgRes = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${unverifiedMediaId}`,
    });
    expect(blockedImgRes.statusCode).toBe(403);

    // Studio photo endpoint serves bytes with Cross-Origin-Resource-Policy: cross-origin
    const studioImgRes = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${studioImageId}`,
    });
    expect(studioImgRes.statusCode).toBe(200);
    expect(studioImgRes.headers['content-type']).toBe('image/png');
    expect(studioImgRes.headers['cross-origin-resource-policy']).toBe('cross-origin');

    // Models without verified image rights, prohibited models, and remixes stay hidden
    const hexRes = await app.inject({ method: 'GET', url: '/api/v1/products?q=Hex%20Pen%20Stand' });
    expect(hexRes.json().total).toBe(0);

    const remixRes = await app.inject({ method: 'GET', url: '/api/v1/products?q=Remixed%20Desk' });
    expect(remixRes.json().total).toBe(0);

    await app.close();
  });
});
