import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { CustomSiteCatalogProvider } from '../src/integrations/customSite/customSite.provider.js';
import { PrintablesCatalogProvider } from '../src/integrations/printables/printables.provider.js';
import { resolveStoreCategory } from '../src/services/categoryMapper.js';
import { MediaByteCache, TtlLruCache } from '../src/utils/responseCache.js';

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

describe('Admin Panel APIs, STL Print-File Download & Multi-Site Sync', () => {
  const tempFiles: string[] = [];

  afterAll(async () => {
    for (const p of tempFiles) {
      await fs.unlink(p).catch(() => {});
    }
  });

  it('returns admin overview metrics and recent orders', async () => {
    const mockPrisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: '11111111-1111-4111-8111-111111111111',
            orderNumber: '#PZ100400',
            status: 'ORDER_PLACED',
            paymentStatus: 'PENDING',
            paymentMethod: 'COD',
            totalAmountPaise: 179_900,
            shippingAddressSnapshot: { city: 'Albelapara', state: 'Chhattisgarh' },
            createdAt: new Date(),
            user: { fullName: 'Uday Chandrakar', phone: '+919800000001', email: null },
            items: [{ id: 'item-1', quantity: 1 }],
          },
        ]),
      },
      product: {
        count: vi.fn().mockResolvedValue(12),
      },
      user: {
        count: vi.fn().mockResolvedValue(4),
      },
      customPrintQuote: {
        count: vi.fn().mockResolvedValue(1),
      },
      catalogSyncLog: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      syncSource: {
        count: vi.fn().mockResolvedValue(1),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/overview' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.metrics.totalRevenueInr).toBe(1799);
    expect(body.metrics.totalOrders).toBe(1);
    expect(body.metrics.unfulfilledOrdersCount).toBe(1);
    expect(body.recentOrders[0].orderNumber).toBe('#PZ100400');
    await app.close();
  });

  it('streams attached .STL binary for an ordered item and returns makerworldUrl when unattached', async () => {
    const orderId = '11111111-1111-4111-8111-111111111111';
    const itemId = '22222222-2222-4222-8222-222222222222';
    const storageDir = path.resolve(process.cwd(), 'storage', 'product-models');
    await fs.mkdir(storageDir, { recursive: true });
    const fileKey = `test-model-${Date.now()}.stl`;
    const filePath = path.join(storageDir, fileKey);
    tempFiles.push(filePath);
    await fs.writeFile(filePath, Buffer.from('solid test\nendsolid test\n'));

    const mockPrisma = {
      orderItem: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({
            id: itemId,
            orderId,
            printFileNameSnapshot: 'voronoi-bowl.stl',
            printFileUrlSnapshot: null,
            makerworldUrlSnapshot: 'https://makerworld.com/en/models/999',
            product: {
              id: 'prod-1',
              slug: 'voronoi-bowl',
              printFileName: 'voronoi-bowl.stl',
              printFileStorageKey: fileKey,
              printFileUrl: null,
              makerworldRef: {
                makerworldUrl: 'https://makerworld.com/en/models/999',
                rawPayload: {},
              },
            },
          })
          .mockResolvedValueOnce({
            id: itemId,
            orderId,
            printFileNameSnapshot: null,
            printFileUrlSnapshot: null,
            makerworldUrlSnapshot: 'https://makerworld.com/en/models/888',
            product: {
              id: 'prod-2',
              slug: 'dragon-lamp',
              printFileName: null,
              printFileStorageKey: null,
              printFileUrl: null,
              makerworldRef: {
                makerworldUrl: 'https://makerworld.com/en/models/888',
                rawPayload: {},
              },
            },
          }),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const dlRes = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/orders/${orderId}/items/${itemId}/print-file`,
    });
    expect(dlRes.statusCode).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('voronoi-bowl.stl');
    expect(dlRes.body).toContain('solid test');

    const missingRes = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/orders/${orderId}/items/${itemId}/print-file`,
    });
    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.json().error.code).toBe('PRINT_FILE_NOT_ATTACHED');
    expect(missingRes.json().error.details.makerworldUrl).toBe(
      'https://makerworld.com/en/models/888'
    );
    await app.close();
  });

  it('parses custom external website JSON catalog feeds with STL URLs', async () => {
    const provider = new CustomSiteCatalogProvider({
      feedUrl: 'https://models.example.com/catalog.json',
      siteName: 'Printables Community',
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            items: [
              {
                id: '42',
                title: 'Voronoi Fruit Bowl',
                url: 'https://models.example.com/models/42',
                imageUrl: 'https://models.example.com/img/42.jpg',
                stlUrl: 'https://models.example.com/files/42.stl',
                filamentGrams: 187,
                printTimeMinutes: 540,
                material: 'PETG',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as unknown as typeof fetch,
    });

    const res = await provider.searchModels({ query: 'bowl', limit: 5 });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].providerSource).toBe('custom_site');
    expect(res.items[0].printFileUrl).toBe('https://models.example.com/files/42.stl');
    expect(res.items[0].printProfiles[0].estimatedFilamentGrams).toBe(187);
  });

  it('parses Printables GraphQL action figure models and maps action figures to figurines category', async () => {
    const provider = new PrintablesCatalogProvider({
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            data: {
              result: {
                items: [
                  {
                    id: '501',
                    name: 'Articulated Mecha Action Figure',
                    slug: 'articulated-mecha-action-figure',
                    summary: 'Poseable 3D printed mecha action figure',
                    ratingAvg: 4.9,
                    likesCount: 420,
                    downloadCount: 2500,
                    user: { publicUsername: 'PrintMaker', handle: 'printmaker' },
                    image: { filePath: 'media/prints/501/images/cover.jpg' },
                    tags: [{ name: 'action figure' }, { name: 'mecha' }],
                    category: { name: 'Toys & Games' },
                    license: { abbreviation: 'CC BY 4.0' },
                  },
                ],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as unknown as typeof fetch,
    });

    const res = await provider.searchModels({ query: 'action figure', limit: 5 });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].providerSource).toBe('printables');
    expect(res.items[0].makerworldModelId).toBe('pr-501');
    expect(res.items[0].imageUrls[0]).toBe('https://media.printables.com/media/prints/501/images/cover.jpg');

    const cat = resolveStoreCategory(
      res.items[0].categories,
      res.items[0].tags,
      res.items[0].title,
      [
        { id: '1', slug: 'toys', name: 'Toys', makerworldCategoryMap: ['Toys & Games'] },
        { id: '2', slug: 'figurines', name: 'Figurines', makerworldCategoryMap: ['Art', 'Figures'] },
      ] as never[]
    );
    expect(cat.slug).toBe('figurines');
  });

  it('ranks relevant anime figures ahead of mechanical parts and excludes single-piece print false positives', async () => {
    const baseProduct = {
      shortDescription: '3D printed statue',
      description: 'Detailed model',
      mrpPaise: 128_000,
      sellingPricePaise: 102_000,
      discountPercent: 20,
      ratingAvg: 4.8,
      reviewCount: 4,
      compatibleMaterials: ['PLA+'],
      baseMaterial: 'PLA+',
      isFunctionalFit: false,
      isFeaturedTrending: false,
      isBestseller: false,
      isNewArrival: true,
      isCustomizable: false,
      customizationHint: null,
      sourceProfileTitle: null,
      images: [{ sourceUrl: 'https://example.com/a.jpg', cdnUrl: null, cacheStatus: 'REMOTE', isPrimary: true }],
      variants: [],
      makerworldRef: null,
      createdAt: new Date(),
    };

    const countMock = vi.fn().mockResolvedValue(2);
    const findManyMock = vi.fn().mockResolvedValue([
      {
        ...baseProduct,
        id: 'prod-unrelated-holder',
        slug: 'one-piece-holder',
        name: 'One Piece Desk Holder',
        externalPrintsCount: 50_000,
        reviewCount: 40,
        tags: ['organizer'],
        category: { id: 'cat-desk', slug: 'desk-accessories', name: 'Desk Accessories' },
      },
      {
        ...baseProduct,
        id: 'prod-luffy',
        slug: 'monkey-d-luffy-gear-5',
        name: 'Monkey D Luffy Gear 5 Figure',
        externalPrintsCount: 120,
        reviewCount: 2,
        tags: ['one piece', 'luffy', 'anime'],
        category: { id: 'cat-anime', slug: 'anime-figures', name: 'Anime & Action Figures' },
      },
    ]);

    const mockPrisma = {
      product: {
        count: countMock,
        findMany: findManyMock,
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
      url: '/api/v1/products?q=one%20piece&sort=popular',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items).toHaveLength(2);
    expect(body.items[0].name).toBe('Monkey D Luffy Gear 5 Figure');

    const whereSerialized = JSON.stringify(findManyMock.mock.calls[0]?.[0]?.where ?? {});
    expect(whereSerialized).toContain('in one piece');
    expect(whereSerialized).toContain('printed in one');
    expect(whereSerialized).toContain('compliant mechanism');

    await app.close();
  });

  it('prevents hardware single-piece prints from entering anime-figures and ranks collector figures above flat bookmarks', async () => {
    const hardwareCat = resolveStoreCategory(
      ['Toys'],
      ['excavator'],
      'Small tractor - flexi excavator (printed in one piece)',
      [
        { id: '1', slug: 'anime-figures', name: 'Anime & Action Figures', makerworldCategoryMap: ['Action Figures'] },
        { id: '2', slug: 'toys', name: 'Toys', makerworldCategoryMap: ['Toys'] },
      ] as never[]
    );
    expect(hardwareCat.slug).toBe('toys');

    const baseProduct = {
      shortDescription: 'Anime model',
      description: 'Anime print',
      mrpPaise: 128_000,
      sellingPricePaise: 102_000,
      discountPercent: 20,
      ratingAvg: 4.8,
      reviewCount: 4,
      compatibleMaterials: ['PLA+'],
      baseMaterial: 'PLA+',
      isFunctionalFit: false,
      isFeaturedTrending: false,
      isBestseller: false,
      isNewArrival: true,
      isCustomizable: false,
      customizationHint: null,
      sourceProfileTitle: null,
      variants: [],
      makerworldRef: null,
      createdAt: new Date(),
    };

    const mockPrisma = {
      product: {
        count: vi.fn().mockResolvedValue(2),
        findMany: vi.fn().mockResolvedValue([
          {
            ...baseProduct,
            id: 'prod-bookmark',
            slug: 'tanjiro-bookmark',
            name: 'Tanjiro Bookmark 2D Plate',
            externalPrintsCount: 9_000,
            reviewCount: 30,
            tags: ['demon slayer', 'bookmark'],
            images: [{ sourceUrl: 'https://example.com/bm.jpg', cdnUrl: null, cacheStatus: 'REMOTE', isPrimary: true }],
            category: { id: 'cat-anime', slug: 'anime-figures', name: 'Anime & Action Figures' },
          },
          {
            ...baseProduct,
            id: 'prod-bust',
            slug: 'tanjiro-kamado-bust',
            name: 'Tanjiro Kamado Bust - Demon Slayer Collector Statue',
            externalPrintsCount: 250,
            reviewCount: 6,
            tags: ['demon slayer', 'tanjiro', 'bust'],
            images: [
              { sourceUrl: 'https://example.com/1.jpg', cdnUrl: null, cacheStatus: 'REMOTE', isPrimary: true },
              { sourceUrl: 'https://example.com/2.jpg', cdnUrl: null, cacheStatus: 'REMOTE', isPrimary: false },
            ],
            category: { id: 'cat-anime', slug: 'anime-figures', name: 'Anime & Action Figures' },
          },
        ]),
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
    const body = res.json();
    expect(body.items[0].name).toBe('Tanjiro Kamado Bust - Demon Slayer Collector Statue');
    await app.close();
  });

  it('orders MakerWorld models on top, Printables in between, and other sources below on popular sort', async () => {
    const baseProduct = {
      shortDescription: '3D print',
      description: 'Model',
      mrpPaise: 90_000,
      sellingPricePaise: 70_000,
      discountPercent: 20,
      ratingAvg: 4.8,
      reviewCount: 4,
      compatibleMaterials: ['PLA+'],
      baseMaterial: 'PLA+',
      isFunctionalFit: false,
      isFeaturedTrending: false,
      isBestseller: false,
      isNewArrival: false,
      isCustomizable: false,
      customizationHint: null,
      sourceProfileTitle: null,
      images: [{ sourceUrl: 'https://example.com/1.jpg', cdnUrl: null, cacheStatus: 'REMOTE', isPrimary: true }],
      variants: [],
      createdAt: new Date(),
      category: { id: 'cat-lamp', slug: 'lamps-lighting', name: 'Lamps & Lighting' },
      tags: ['lamp'],
    };

    const mwItem = {
      ...baseProduct,
      id: 'prod-mw',
      slug: 'mw-voronoi-lamp',
      name: 'MakerWorld Voronoi Lamp',
      externalPrintsCount: 150,
      makerworldRef: {
        providerSource: 'fetchlayer',
        creatorName: 'MWCreator',
        creatorUrl: null,
        designTitle: 'MakerWorld Voronoi Lamp',
        makerworldUrl: 'https://makerworld.com/en/models/100',
        licenseType: 'CC BY 4.0',
        canonicalLicenseName: null,
        licenseDeedUrl: null,
      },
    };
    const prItem = {
      ...baseProduct,
      id: 'prod-pr',
      slug: 'pr-voronoi-lamp',
      name: 'Printables Voronoi Lamp',
      externalPrintsCount: 5_000,
      makerworldRef: {
        providerSource: 'printables',
        creatorName: 'PRCreator',
        creatorUrl: null,
        designTitle: 'Printables Voronoi Lamp',
        makerworldUrl: 'https://www.printables.com/model/200',
        licenseType: 'CC BY 4.0',
        canonicalLicenseName: null,
        licenseDeedUrl: null,
      },
    };
    const skItem = {
      ...baseProduct,
      id: 'prod-sk',
      slug: 'sk-voronoi-lamp',
      name: 'Sketchfab Voronoi Lamp',
      externalPrintsCount: 9_000,
      makerworldRef: {
        providerSource: 'sketchfab',
        creatorName: 'SKCreator',
        creatorUrl: null,
        designTitle: 'Sketchfab Voronoi Lamp',
        makerworldUrl: 'https://sketchfab.com/3d-models/300',
        licenseType: 'CC BY 4.0',
        canonicalLicenseName: null,
        licenseDeedUrl: null,
      },
    };

    const findManyMock = vi
      .fn()
      .mockResolvedValueOnce([mwItem])
      .mockResolvedValueOnce([skItem, prItem, mwItem]);

    const mockPrisma = {
      product: {
        count: vi.fn().mockResolvedValue(3),
        findMany: findManyMock,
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
      url: '/api/v1/products?category=lamps-lighting&sort=popular',
    });
    expect(res.statusCode).toBe(200);
    const names = res.json().items.map((x: { name: string }) => x.name);
    expect(names).toEqual([
      'MakerWorld Voronoi Lamp',
      'Printables Voronoi Lamp',
      'Sketchfab Voronoi Lamp',
    ]);
    await app.close();
  });

  it('coalesces 100 concurrent cache misses into one compute call and evicts oversized media RAM entries cleanly', async () => {
    const cache = new TtlLruCache<{ ok: boolean }>(10);
    let computeCount = 0;
    const compute = async () => {
      computeCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true };
    };

    const batch = await Promise.all(
      Array.from({ length: 100 }, () => cache.getOrCompute('home:v2', 10_000, compute))
    );
    expect(computeCount).toBe(1);
    expect(batch.every((x) => x.ok)).toBe(true);

    const media = new MediaByteCache(10, 5, 6);
    media.set('img-1', { bytes: Buffer.alloc(6), mime: 'image/jpeg', etag: '"1"' });
    media.set('img-2', { bytes: Buffer.alloc(6), mime: 'image/jpeg', etag: '"2"' });
    expect(media.get('img-1')).toBeUndefined();
    expect(media.get('img-2')?.etag).toBe('"2"');
  });

  it('enforces MakerWorld-only filter in catalog queries and archives Printables/Sketchfab models via admin cleanup', async () => {
    const prodUpdateMany = vi.fn().mockResolvedValue({ count: 2670 });
    const mwUpdateMany = vi.fn().mockResolvedValue({ count: 2670 });
    const prodCount = vi.fn().mockResolvedValue(62);
    const findManyMock = vi.fn().mockResolvedValue([]);

    const mockPrisma = {
      product: {
        count: prodCount,
        findMany: findManyMock,
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          product: { updateMany: prodUpdateMany, count: prodCount },
          makerWorldModel: { updateMany: mwUpdateMany },
        })
      ),
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const catRes = await app.inject({ method: 'GET', url: '/api/v1/products?limit=12' });
    expect(catRes.statusCode).toBe(200);
    const whereClauseJson = JSON.stringify(findManyMock.mock.calls[0]?.[0]?.where ?? {});
    expect(whereClauseJson).toContain('makerworld.com');
    expect(whereClauseJson).toContain('fetchlayer');

    const cleanupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/catalog/makerworld-only',
    });
    expect(cleanupRes.statusCode).toBe(200);
    expect(cleanupRes.json()).toEqual({
      archivedProductsCount: 2670,
      archivedUpstreamModelsCount: 2670,
      remainingPublishedCount: 62,
    });
    expect(prodUpdateMany).toHaveBeenCalledTimes(1);
    expect(mwUpdateMany).toHaveBeenCalledTimes(1);
    await app.close();
  });
});
