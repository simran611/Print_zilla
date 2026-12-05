import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Redis } from 'ioredis';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import type {
  IMakerWorldProvider,
  MakerWorldDesignMetadata,
} from '../src/integrations/makerworld/types.js';
import { runMakerWorldSync } from '../src/services/catalogSyncService.js';
import { getImageStorageDir } from '../src/services/imageCacheService.js';
import {
  isSafeExternalHttpUrl,
  sanitizeMakerWorldModelForPipeline,
} from '../src/services/pipelineGuard.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0e8AAAAASUVORK5CYII=',
  'base64'
);

const GUARD_TEST_IDS = ['test-guard-bysa-1', 'test-guard-unprintable-2'];

function createGuardStubProvider(): IMakerWorldProvider {
  const validBysa: MakerWorldDesignMetadata = {
    providerSource: 'fetchlayer',
    makerworldModelId: 'test-guard-bysa-1',
    makerworldUrl: 'https://makerworld.com/en/models/test-guard-bysa-1',
    title: '<script>alert(1)</script>Spiral Planter Bowl',
    description: 'Creator promo',
    creatorName: '<b>SafeMaker</b>',
    categories: ['Home Decor'],
    tags: ['planter', 'bowl'],
    imageUrls: ['https://makerworld.bblmw.com/planter.png', 'http://127.0.0.1/ssrf.png'],
    imageCandidates: [
      {
        url: 'https://makerworld.bblmw.com/planter.png',
        sourceScope: 'model_gallery',
        isRealLifePhoto: true,
      },
      {
        url: 'http://127.0.0.1/ssrf.png',
        sourceScope: 'model_gallery',
        isRealLifePhoto: false,
      },
    ],
    licenseType: 'BY-SA',
    originalsCount: 1,
    hasContest: true,
    isExclusiveProgram: false,
    isPrintable: true,
    downloadsCount: 150,
    likesCount: 30,
    printsCount: 15,
    ratingAvg: 9.5,
    printProfiles: [
      {
        profileId: 'prof-good',
        title: '<img src=x onerror=alert(1)>0.2mm Standard',
        estimatedFilamentGrams: 95,
        estimatedPrintTimeMinutes: 140,
        needsAms: false,
        filamentColors: ['White'],
      },
    ],
    providerNotes: [],
    rawPayload: { test: true },
  };

  const unprintable: MakerWorldDesignMetadata = {
    ...validBysa,
    makerworldModelId: 'test-guard-unprintable-2',
    makerworldUrl: 'https://makerworld.com/en/models/test-guard-unprintable-2',
    title: 'Broken 2D Vector Only',
    isPrintable: false,
  };

  return {
    providerName: 'fetchlayer',
    async searchModels() {
      return {
        items: [validBysa, unprintable],
        hasMore: false,
        providerNotes: [],
        creditsOrRequestsUsed: 1,
      };
    },
    async getModelById(id: string) {
      return {
        model: id === validBysa.makerworldModelId ? validBysa : unprintable,
        creditsOrRequestsUsed: 1,
      };
    },
    async getCategories() {
      return [];
    },
    async downloadMedia() {
      return { buffer: TINY_PNG, contentType: 'image/png' };
    },
  };
}

describe('Pipeline Guardrails, Auto-Publish Without Owner Verification & Owner Removal', () => {
  const prisma = getPrismaClient(process.env.DATABASE_URL);
  const createdSyncLogIds: string[] = [];
  const createdFiles: string[] = [];

  afterAll(async () => {
    const mws = await prisma.makerWorldModel.findMany({
      where: { makerworldModelId: { in: GUARD_TEST_IDS } },
      include: { product: { include: { images: true } } },
    });
    for (const mw of mws) {
      for (const img of mw.product?.images ?? []) {
        if (img.cachedStorageKey) createdFiles.push(img.cachedStorageKey);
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

  it('blocks SSRF/private-network URLs and sanitizes XSS/corrupt metrics cleanly', () => {
    expect(isSafeExternalHttpUrl('https://makerworld.bblmw.com/demo.jpg')).toBe(true);
    expect(isSafeExternalHttpUrl('http://127.0.0.1:4000/secret')).toBe(false);
    expect(isSafeExternalHttpUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeExternalHttpUrl('http://192.168.1.5/img.png')).toBe(false);
    expect(isSafeExternalHttpUrl('javascript:alert(1)')).toBe(false);

    const sanitized = sanitizeMakerWorldModelForPipeline({
      providerSource: 'fetchlayer',
      makerworldModelId: '999',
      makerworldUrl: 'javascript:alert(1)',
      title: '<script>evil()</script>Clean Vase',
      creatorName: '<b>Creator</b>',
      categories: [],
      tags: [],
      imageUrls: ['http://10.0.0.1/hack.png', 'https://makerworld.bblmw.com/ok.png'],
      licenseType: 'BY-SA',
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: -50,
      likesCount: 10,
      printsCount: 2,
      ratingAvg: 99,
      printProfiles: [],
      providerNotes: [],
      rawPayload: {},
    });

    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.model.title).toBe('Clean Vase');
      expect(sanitized.model.creatorName).toBe('Creator');
      expect(sanitized.model.makerworldUrl).toBe('https://makerworld.com/en/models/999');
      expect(sanitized.model.imageUrls).toEqual(['https://makerworld.bblmw.com/ok.png']);
      expect(sanitized.model.downloadsCount).toBe(0);
      expect(sanitized.model.ratingAvg).toBe(5);
    }

    const rejected = sanitizeMakerWorldModelForPipeline({
      providerSource: 'fetchlayer',
      makerworldModelId: '998',
      makerworldUrl: 'https://makerworld.com/en/models/998',
      title: 'Non Printable',
      creatorName: 'Creator',
      categories: [],
      tags: [],
      imageUrls: [],
      licenseType: 'CC0',
      isExclusiveProgram: false,
      isPrintable: false,
      downloadsCount: 0,
      likesCount: 0,
      printsCount: 0,
      ratingAvg: 4.5,
      printProfiles: [],
      providerNotes: [],
      rawPayload: {},
    });
    expect(rejected.ok).toBe(false);
  });

  it('auto-publishes safe MakerWorld designs without owner verification and honors sticky owner removal + restore', async () => {
    const provider = createGuardStubProvider();
    const sync1 = await runMakerWorldSync({
      prisma,
      provider,
      options: {
        query: 'spiral planter',
        limit: 5,
        cacheImages: true,
        autoImagePolicy: 'renders_only',
        allowOwnerApprovedMedia: true,
        autoPublishAllImported: true,
      },
    });
    createdSyncLogIds.push(sync1.syncLogId);

    expect(sync1.modelsFetched).toBe(2);
    expect(sync1.modelsPublished).toBe(1);
    expect(sync1.modelsHeldForReview).toBe(1); // unprintable design quarantined cleanly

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

    const beforeRemove = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=Spiral%20Planter%20Bowl',
    });
    expect(beforeRemove.json().total).toBe(1);
    const createdProduct = beforeRemove.json().items[0];
    expect(createdProduct.name).toBe('Spiral Planter Bowl');

    // Owner removes product from website
    const removeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/owner/products/${createdProduct.id}/remove`,
    });
    expect(removeRes.statusCode).toBe(200);
    expect(removeRes.json().product.publishStatus).toBe('ARCHIVED');

    // Storefront immediately hides it
    const afterRemove = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=Spiral%20Planter%20Bowl',
    });
    expect(afterRemove.json().total).toBe(0);

    // Re-running sync NEVER resurrects an owner-removed product
    const sync2 = await runMakerWorldSync({
      prisma,
      provider,
      options: {
        query: 'spiral planter',
        limit: 5,
        cacheImages: true,
        autoPublishAllImported: true,
      },
    });
    createdSyncLogIds.push(sync2.syncLogId);
    expect(sync2.modelsPublished).toBe(0);

    const stillHidden = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=Spiral%20Planter%20Bowl',
    });
    expect(stillHidden.json().total).toBe(0);

    // Owner can restore if desired
    const restoreRes = await app.inject({
      method: 'POST',
      url: `/api/v1/owner/products/${createdProduct.id}/restore`,
    });
    expect(restoreRes.statusCode).toBe(200);
    expect(restoreRes.json().product.publishStatus).toBe('PUBLISHED');

    const restoredCheck = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=Spiral%20Planter%20Bowl',
    });
    expect(restoredCheck.json().total).toBe(1);

    await app.close();
  });
});
