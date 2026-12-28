import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import {
  calculateDeliveryFeePaise,
  getStoreDeliveryConfig,
} from '../src/services/deliveryConfig.js';
import {
  calculateBulkDiscount,
  calculateRewardPointsEarned,
  estimateDeliveryForPinCode,
  validateAndComputeCoupon,
} from '../src/services/commerceFeatures.js';

describe('Amazon/Flipkart Commerce Suite Helpers & Endpoints', () => {
  it('computes tiered bulk quantity discounts accurately', () => {
    expect(calculateBulkDiscount(100_000, 1)).toEqual({
      bulkDiscountPercent: 0,
      bulkDiscountPaise: 0,
    });
    expect(calculateBulkDiscount(100_000, 2)).toEqual({
      bulkDiscountPercent: 5,
      bulkDiscountPaise: 5_000,
    });
    expect(calculateBulkDiscount(100_000, 5)).toEqual({
      bulkDiscountPercent: 10,
      bulkDiscountPaise: 10_000,
    });
  });

  it('estimates PIN code delivery dates and validates 6-digit Indian PINs', () => {
    const metro = estimateDeliveryForPinCode('400001');
    expect(metro.serviceable).toBe(true);
    expect(metro.zone).toBe('Metro Priority Express');
    expect(metro.estimatedDaysMin).toBe(2);
    expect(metro.codAvailable).toBe(true);

    expect(() => estimateDeliveryForPinCode('012345')).toThrow(/6-digit/i);
  });

  it('computes 5% reward points and enforces coupon minimum order & first-order rules', async () => {
    expect(calculateRewardPointsEarned(100_000)).toBe(50);

    const mockPrisma = {
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-1',
          code: 'WELCOME10',
          title: 'Welcome 10%',
          discountType: 'PERCENT',
          discountValue: 10,
          minOrderPaise: 49900,
          maxDiscountPaise: 25000,
          maxUses: null,
          usedCount: 0,
          firstOrderOnly: true,
          isActive: true,
          expiresAt: null,
        }),
      },
      order: {
        count: vi.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1),
      },
    } as unknown as PrismaClient;

    const validRes = await validateAndComputeCoupon({
      prisma: mockPrisma,
      code: 'welcome10',
      subtotalAfterBulkPaise: 100_000,
      userId: 'u-new',
    });
    expect(validRes.couponDiscountPaise).toBe(10_000);

    await expect(
      validateAndComputeCoupon({
        prisma: mockPrisma,
        code: 'WELCOME10',
        subtotalAfterBulkPaise: 100_000,
        userId: 'u-repeat',
      })
    ).rejects.toThrow(/first order/i);

    await expect(
      validateAndComputeCoupon({
        prisma: mockPrisma,
        code: 'WELCOME10',
        subtotalAfterBulkPaise: 30_000,
        userId: null,
      })
    ).rejects.toThrow(/Minimum order/i);
  });

  it('serves GET /api/v1/pincode/:pinCode and POST /api/v1/coupons/validate', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
    });
    const mockPrisma = {
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-2',
          code: 'PRINT100',
          title: 'Flat 100 Off',
          discountType: 'FLAT',
          discountValue: 100,
          minOrderPaise: 99_900,
          maxDiscountPaise: null,
          maxUses: null,
          usedCount: 0,
          firstOrderOnly: false,
          isActive: true,
          expiresAt: null,
        }),
      },
    } as unknown as PrismaClient;
    const mockRedis = { status: 'ready', disconnect: vi.fn() } as unknown as Redis;
    const { app } = await buildApp({ env, prisma: mockPrisma, redis: mockRedis, logger: false });

    const pinRes = await app.inject({ method: 'GET', url: '/api/v1/pincode/110001' });
    expect(pinRes.statusCode).toBe(200);
    expect(pinRes.json().pinCode).toBe('110001');
    expect(pinRes.json().codAvailable).toBe(true);

    const couponRes = await app.inject({
      method: 'POST',
      url: '/api/v1/coupons/validate',
      payload: { code: 'PRINT100', subtotalInr: 1200 },
    });
    expect(couponRes.statusCode).toBe(200);
    expect(couponRes.json()).toMatchObject({
      valid: true,
      code: 'PRINT100',
      discountInr: 100,
      finalSubtotalInr: 1100,
      deliveryFeeInr: 0,
      totalInr: 1100,
    });
    await app.close();
  });

  it('applies admin-configured manual delivery charge and threshold=0 override in checkout & cart', async () => {
    const customConfig = {
      freeShippingThresholdPaise: 0,
      standardDeliveryFeePaise: 14900,
    };
    expect(calculateDeliveryFeePaise(150_000, 1, customConfig)).toBe(14900);
    expect(calculateDeliveryFeePaise(150_000, 1, {
      freeShippingThresholdPaise: 99_900,
      standardDeliveryFeePaise: 14900,
    })).toBe(0);

    const mockPrisma = {
      storeSetting: {
        findUnique: vi.fn().mockResolvedValue(customConfig),
      },
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-3',
          code: 'VIP50',
          title: 'Flat 50 Off',
          discountType: 'FLAT',
          discountValue: 50,
          minOrderPaise: 0,
          maxDiscountPaise: null,
          maxUses: null,
          usedCount: 0,
          firstOrderOnly: false,
          isActive: true,
          expiresAt: null,
        }),
      },
    } as unknown as PrismaClient;

    const loaded = await getStoreDeliveryConfig(mockPrisma);
    expect(loaded).toEqual(customConfig);

    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
    });
    const mockRedis = { status: 'ready', disconnect: vi.fn() } as unknown as Redis;
    const { app } = await buildApp({ env, prisma: mockPrisma, redis: mockRedis, logger: false });

    const couponRes = await app.inject({
      method: 'POST',
      url: '/api/v1/coupons/validate',
      payload: { code: 'VIP50', subtotalInr: 1200 },
    });
    expect(couponRes.statusCode).toBe(200);
    expect(couponRes.json()).toMatchObject({
      valid: true,
      discountInr: 50,
      finalSubtotalInr: 1150,
      deliveryFeeInr: 149,
      totalInr: 1299,
    });
    await app.close();
  });
});
