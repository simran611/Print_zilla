import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
  REDIS_URL: 'redis://127.0.0.1:6379',
});

function createMockRedis(): Redis {
  return {
    status: 'ready',
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  } as unknown as Redis;
}

describe('Guest Cart API (no mandatory login)', () => {
  it('returns an empty cart for anonymous GET /api/v1/cart without tokens', async () => {
    const prisma = {} as PrismaClient;
    const { app } = await buildApp({
      env: testEnv,
      prisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/cart' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      items: [],
      savedForLater: [],
      summary: { itemCount: 0, totalInr: 0 },
    });
    await app.close();
  });

  it('rejects POST /api/v1/cart/items with 400 when both auth and x-guest-token are missing', async () => {
    const prisma = {} as PrismaClient;
    const { app } = await buildApp({
      env: testEnv,
      prisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/items',
      payload: {
        productId: '11111111-1111-4111-8111-111111111111',
        quantity: 1,
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('CART_TOKEN_REQUIRED');
    await app.close();
  });

  it('allows adding items to a guest cart using x-guest-token without logging in', async () => {
    const productId = '11111111-1111-4111-8111-111111111111';
    const cartId = '22222222-2222-4222-8222-222222222222';
    const itemId = '33333333-3333-4333-8333-333333333333';

    const mockPrisma = {
      cart: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: cartId, guestToken: 'guest-token-1234' }),
      },
      product: {
        findFirst: vi.fn().mockResolvedValue({
          id: productId,
          slug: 'dragon-lamp',
          name: 'Dragon Lamp',
          baseMaterial: 'PLA+',
          mrpPaise: 120000,
          sellingPricePaise: 99900,
          publishStatus: 'PUBLISHED',
          deletedAt: null,
          variants: [],
        }),
      },
      cartItem: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: itemId }),
        findMany: vi.fn().mockResolvedValue([
          {
            id: itemId,
            cartId,
            productId,
            variantId: null,
            quantity: 2,
            customNote: null,
            savedForLater: false,
            deletedAt: null,
            product: {
              id: productId,
              slug: 'dragon-lamp',
              name: 'Dragon Lamp',
              baseMaterial: 'PLA+',
              mrpPaise: 120000,
              sellingPricePaise: 99900,
              publishStatus: 'PUBLISHED',
              deletedAt: null,
              category: { name: 'Lamps & Lighting' },
              images: [{ cdnUrl: '/images/hero-showcase.jpg', sourceUrl: '/images/hero-showcase.jpg', cacheStatus: 'CACHED' }],
            },
            variant: null,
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
      method: 'POST',
      url: '/api/v1/cart/items',
      headers: { 'x-guest-token': 'guest-token-1234' },
      payload: { productId, quantity: 2 },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.summary.itemCount).toBe(2);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].name).toBe('Dragon Lamp');
    await app.close();
  });

  it('requires authentication for POST /api/v1/cart/merge', async () => {
    const prisma = {} as PrismaClient;
    const { app } = await buildApp({
      env: testEnv,
      prisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/merge',
      headers: { 'x-guest-token': 'guest-token-1234' },
      payload: {},
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});
