import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { signJwtToken } from '../src/utils/auth.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
  REDIS_URL: 'redis://127.0.0.1:6379',
  AUTH_JWT_SECRET: 'test_secret_key_for_admin_pricing_reviews_1234',
});

const testAdminToken = signJwtToken(
  { userId: 'admin-1', email: 'admin@printora.in', role: 'SUPER_ADMIN' },
  testEnv.AUTH_JWT_SECRET
);

function createMockRedis(): Redis {
  return {
    status: 'ready',
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  } as unknown as Redis;
}

describe('Admin Product/Order Editing, Availability & Customer Review Ratings', () => {
  it('allows admin to update product price, custom discount, variant pricing, and availability', async () => {
    const productId = '11111111-1111-4111-8111-111111111111';
    const updatedProductRecord = {
      id: productId,
      slug: 'dragon-figurine',
      name: 'Dragon Figurine',
      sellingPricePaise: 60000,
      mrpPaise: 75000,
      discountPercent: 20,
      isAutoPriced: false,
      isAvailable: false,
    };

    const variantUpdatesCalls: Array<unknown> = [];
    const mockTx = {
      makerWorldModel: { update: vi.fn() },
      product: { update: vi.fn().mockResolvedValue(updatedProductRecord) },
      productVariant: {
        update: vi.fn().mockImplementation(async (args: unknown) => {
          variantUpdatesCalls.push(args);
          return args;
        }),
      },
    };

    const mockPrisma = {
      product: {
        findFirst: vi.fn().mockResolvedValue({
          id: productId,
          slug: 'dragon-figurine',
          name: 'Dragon Figurine',
          sellingPricePaise: 45000,
          mrpPaise: 56000,
          discountPercent: 20,
          isAutoPriced: true,
          priceOverridePaise: null,
          isAvailable: true,
          makerworldRefId: null,
          makerworldRef: null,
          variants: [
            { id: 'v1', sizeLabel: '90g', inStock: true, stockCount: 25, estimatedFilamentG: 90 },
          ],
        }),
      },
      $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/products/${productId}`,
      headers: { authorization: `Bearer ${testAdminToken}` },
      payload: {
        priceInr: 600,
        discountPercent: 20,
        isAvailable: false,
        variantUpdates: [{ sizeLabel: '90g', priceInr: 620, inStock: false }],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      updated: true,
      product: {
        priceInr: 600,
        mrpInr: 750,
        discountPercent: 20,
        isAutoPriced: false,
        isAvailable: false,
      },
    });
    expect(variantUpdatesCalls.length).toBe(1);
    await app.close();
  });

  it('recalculates product ratingAvg and reviewCount strictly from submitted customer reviews', async () => {
    const productId = '11111111-1111-4111-8111-111111111111';
    const userId = '22222222-2222-4222-8222-222222222222';
    const token = signJwtToken(
      { userId, email: 'buyer@printora.in', role: 'CUSTOMER' },
      testEnv.AUTH_JWT_SECRET
    );

    const productUpdateMock = vi.fn().mockResolvedValue({});
    const mockTx = {
      productReview: {
        upsert: vi.fn().mockResolvedValue({
          id: 'rev-1',
          rating: 4,
          title: 'Crisp surface finish',
          comment: 'Very sturdy print and accurate dimensions.',
          variantLabel: '90g',
          isVerifiedPurchase: true,
          createdAt: new Date('2026-12-11T10:00:00Z'),
          user: { fullName: 'Abhay Kushwaha' },
        }),
        aggregate: vi.fn().mockResolvedValue({
          _avg: { rating: 4.5 },
          _count: { _all: 2 },
        }),
      },
      product: {
        update: productUpdateMock,
      },
    };

    const mockPrisma = {
      user: {
        findFirst: vi.fn().mockResolvedValue({
          id: userId,
          permanentlyBanned: false,
          blockedUntil: null,
          isActive: true,
          deletedAt: null,
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      userSession: {
        findFirst: vi.fn().mockResolvedValue({ id: 'sess-1', revokedAt: null }),
      },
      product: {
        findFirst: vi.fn().mockResolvedValue({ id: productId, slug: 'dragon-figurine' }),
      },
      orderItem: {
        count: vi.fn().mockResolvedValue(1),
      },
      $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/products/dragon-figurine/reviews',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        rating: 4,
        title: 'Crisp surface finish',
        comment: 'Very sturdy print and accurate dimensions.',
        variantLabel: '90g',
      },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      rating: 4.5,
      reviewCount: 2,
      review: {
        userName: 'Abhay Kushwaha',
        rating: 4,
        verifiedPurchase: true,
      },
    });
    expect(productUpdateMock).toHaveBeenCalledWith({
      where: { id: productId },
      data: { ratingAvg: 4.5, reviewCount: 2 },
    });
    await app.close();
  });

  it('allows admin to edit order discount, delivery fee, payment status, and item prices cleanly', async () => {
    const orderId = '44444444-4444-4444-8444-444444444444';
    const itemId = '55555555-5555-4555-8555-555555555555';

    const mockTx = {
      orderItem: {
        update: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([
          { id: itemId, unitPricePaise: 70000, unitMrpPaise: 90000, quantity: 1 },
        ]),
      },
      orderStatusHistory: { create: vi.fn().mockResolvedValue({}) },
      order: {
        update: vi.fn().mockResolvedValue({
          id: orderId,
          orderNumber: '#PZ-1001',
          status: 'PRINTING',
          paymentStatus: 'PAID',
          subtotalMrpPaise: 90000,
          discountPaise: 25000,
          deliveryFeePaise: 0,
          totalAmountPaise: 65000,
          courierName: 'Delhivery',
          trackingNumber: 'DLV12345',
        }),
      },
    };

    const mockPrisma = {
      order: {
        findFirst: vi.fn().mockResolvedValue({
          id: orderId,
          orderNumber: '#PZ-1001',
          status: 'ORDER_PLACED',
          paymentStatus: 'PENDING',
          subtotalMrpPaise: 90000,
          discountPaise: 10000,
          deliveryFeePaise: 0,
          items: [{ id: itemId, unitPricePaise: 80000, unitMrpPaise: 90000, quantity: 1 }],
        }),
      },
      $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/orders/${orderId}`,
      headers: { authorization: `Bearer ${testAdminToken}` },
      payload: {
        status: 'PRINTING',
        paymentStatus: 'PAID',
        discountInr: 250,
        deliveryFeeInr: 0,
        courierName: 'Delhivery',
        trackingNumber: 'DLV12345',
        itemUpdates: [{ id: itemId, unitPriceInr: 700 }],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      updated: true,
      order: {
        status: 'PRINTING',
        paymentStatus: 'PAID',
        discountInr: 250,
        totalAmountInr: 650,
      },
    });
    await app.close();
  });
});
