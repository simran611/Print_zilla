import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
  REDIS_URL: 'redis://127.0.0.1:6379',
  REQUIRE_ADMIN_AUTH: 'false',
});

function createMockRedis(): Redis {
  return {
    status: 'ready',
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  } as unknown as Redis;
}

function makeProduct(overrides: {
  id: string;
  name: string;
  tags?: string[];
  shortDescription?: string;
  categorySlug?: string;
  categoryName?: string;
  externalPrintsCount?: number;
}) {
  return {
    id: overrides.id,
    slug: overrides.id,
    name: overrides.name,
    shortDescription: overrides.shortDescription ?? 'Made-to-order PLA+ 3D print',
    description: 'Detailed MakerWorld model',
    mrpPaise: 120_000,
    sellingPricePaise: 96_000,
    discountPercent: 20,
    ratingAvg: 4.8,
    reviewCount: 3,
    externalPrintsCount: overrides.externalPrintsCount ?? 100,
    compatibleMaterials: ['PLA+'],
    baseMaterial: 'PLA+',
    isFunctionalFit: false,
    isFeaturedTrending: false,
    isBestseller: false,
    isNewArrival: true,
    isCustomizable: false,
    isAvailable: true,
    customizationHint: null,
    sourceProfileTitle: null,
    tags: overrides.tags ?? [],
    images: [
      {
        sourceUrl: 'https://makerworld.bblmw.com/example.jpg',
        cdnUrl: null,
        cacheStatus: 'REMOTE',
        rightsStatus: 'VERIFIED',
        sortOrder: 0,
        isPrimary: true,
      },
    ],
    variants: [],
    makerworldRef: {
      providerSource: 'fetchlayer',
      makerworldUrl: 'https://makerworld.com/en/models/12345-test',
      makerworldModelId: '12345',
      creatorName: 'Maker',
      licenseType: 'Standard Digital File License',
      commercialVerificationStatus: 'VERIFIED',
      estimatedFilamentG: 90,
      estimatedPrintTimeMin: 180,
      heightMm: 140,
      dimensionsText: '100x100x140mm',
    },
    category: {
      id: `cat-${overrides.categorySlug ?? 'anime-figures'}`,
      slug: overrides.categorySlug ?? 'anime-figures',
      name: overrides.categoryName ?? 'Anime & Action Figures',
    },
    createdAt: new Date(),
  };
}

describe('Exact Catalog Search & Suggestions', () => {
  it('filters out tag-stuffed mismatches, short-word substring noise, and keeps compound equivalents', async () => {
    const sampleProducts = [
      makeProduct({
        id: 'iron-man-mk46',
        name: 'Iron Man MK 46 Helmet',
        tags: ['iron man', 'marvel'],
        externalPrintsCount: 50,
      }),
      makeProduct({
        id: 'dr-doom-stuffed',
        name: 'Dr Doom Mask - Marvel Doctor Doom Helmet',
        tags: ['ironman', 'marvel', 'doom'],
        externalPrintsCount: 50_000,
      }),
      makeProduct({
        id: 'intricate-dragon',
        name: 'Intricate Crystal Dragon',
        tags: ['dragon', 'intricate'],
        externalPrintsCount: 9_000,
      }),
      makeProduct({
        id: 'cat-grooming',
        name: 'Cat Grooming Figurine',
        tags: ['cat'],
        externalPrintsCount: 20,
      }),
      makeProduct({
        id: 'print-in-parts',
        name: 'Hero Print in Parts (AMS)',
        tags: ['anime'],
        externalPrintsCount: 8_000,
      }),
      makeProduct({
        id: 'wall-art-goku',
        name: 'Dragon Ball Wall Art Decor',
        tags: ['wall art'],
        externalPrintsCount: 15,
      }),
    ];

    const mockPrisma = {
      product: {
        count: vi.fn().mockResolvedValue(sampleProducts.length),
        findMany: vi.fn().mockResolvedValue(sampleProducts),
      },
      category: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const ironmanRes = await app.inject({ method: 'GET', url: '/api/v1/products?q=ironman' });
    expect(ironmanRes.statusCode).toBe(200);
    expect(ironmanRes.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Iron Man MK 46 Helmet',
    ]);
    expect(ironmanRes.json().items[0].images[0]).toBe(
      'https://makerworld.bblmw.com/example.jpg?x-oss-process=image/resize,w_480/format,webp'
    );

    const catRes = await app.inject({ method: 'GET', url: '/api/v1/products?q=cat' });
    expect(catRes.statusCode).toBe(200);
    expect(catRes.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Cat Grooming Figurine',
    ]);

    const artRes = await app.inject({ method: 'GET', url: '/api/v1/products?q=art' });
    expect(artRes.statusCode).toBe(200);
    expect(artRes.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Dragon Ball Wall Art Decor',
    ]);

    const suggestRes = await app.inject({
      method: 'GET',
      url: '/api/v1/products/suggestions?q=ironman',
    });
    expect(suggestRes.statusCode).toBe(200);
    expect(suggestRes.json().products.map((i: { name: string }) => i.name)).toEqual([
      'Iron Man MK 46 Helmet',
    ]);

    await app.close();
  });

  it('does not mix other characters on single-character search or drop qualifier words on multi-word search', async () => {
    const sampleProducts = [
      makeProduct({ id: 'naruto-uzumaki', name: 'Naruto Uzumaki Action Figure', tags: ['naruto'] }),
      makeProduct({ id: 'kakashi-figure', name: 'Kakashi Hatake Bust', tags: ['naruto'] }),
      makeProduct({
        id: 'naruto-led-lamp',
        name: 'Naruto Rasengan LED Lamp',
        tags: ['naruto', 'lamp'],
        categorySlug: 'lamps-lighting',
        categoryName: 'Lamps & Lighting',
      }),
      makeProduct({ id: 'tanjiro-sword', name: 'Tanjiro Katana Demon Slayer', tags: ['tanjiro'] }),
      makeProduct({ id: 'nezuko-chibi', name: 'Nezuko Kamado Chibi Figure', tags: ['demon slayer'] }),
    ];

    const mockPrisma = {
      product: {
        count: vi.fn().mockResolvedValue(sampleProducts.length),
        findMany: vi.fn().mockResolvedValue(sampleProducts),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const tanjiroRes = await app.inject({ method: 'GET', url: '/api/v1/products?q=tanjiro' });
    expect(tanjiroRes.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Tanjiro Katana Demon Slayer',
    ]);

    const narutoLampRes = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=naruto%20lamp',
    });
    expect(narutoLampRes.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Naruto Rasengan LED Lamp',
    ]);

    await app.close();
  });

  it('places owner-collection models first on popular browse without breaking search relevance', async () => {
    const highDownloadOld = makeProduct({
      id: 'old-popular-dragon',
      name: 'Crystal Dragon Collector Statue',
      tags: ['dragon'],
      externalPrintsCount: 95_000,
    });
    const newlyImportedCollection = makeProduct({
      id: 'collection-new-model',
      name: 'Next-Level Custom Mech Figure',
      tags: ['owner-collection', 'mech'],
      externalPrintsCount: 5,
    });

    const mockPrisma = {
      product: {
        count: vi.fn().mockResolvedValue(2),
        findMany: vi
          .fn()
          .mockResolvedValueOnce([highDownloadOld])
          .mockResolvedValueOnce([highDownloadOld, newlyImportedCollection])
          .mockResolvedValueOnce([newlyImportedCollection]),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/products?sort=popular' });
    expect(res.statusCode).toBe(200);
    expect(res.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Next-Level Custom Mech Figure',
      'Crystal Dragon Collector Statue',
    ]);

    await app.close();
  });

  it('shows action-figure-featured and pasted action figures at the start of anime-figures category', async () => {
    const genericOldFigure = makeProduct({
      id: 'generic-old',
      name: 'Generic Chibi Keyring Model',
      tags: ['chibi'],
      externalPrintsCount: 50_000,
    });
    const collectionItem = makeProduct({
      id: 'collection-dragon',
      name: 'Custom Studio Ornament',
      tags: ['owner-collection'],
      externalPrintsCount: 20,
    });
    const pinnedActionFigure = makeProduct({
      id: 'batman-motorcycle',
      name: 'Batman riding a motorcycle figurine display!',
      tags: ['action-figure-featured', 'batman'],
      externalPrintsCount: 15,
    });

    const mockPrisma = {
      product: {
        count: vi.fn().mockResolvedValue(3),
        findMany: vi
          .fn()
          .mockResolvedValueOnce([genericOldFigure])
          .mockResolvedValueOnce([genericOldFigure, collectionItem, pinnedActionFigure])
          .mockResolvedValueOnce([collectionItem])
          .mockResolvedValueOnce([pinnedActionFigure]),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/products?category=anime-figures&sort=popular',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().items.map((i: { name: string }) => i.name)).toEqual([
      'Batman riding a motorcycle figurine display!',
      'Custom Studio Ornament',
      'Generic Chibi Keyring Model',
    ]);

    await app.close();
  });
});
