import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { clearRateLimitBucketsForTests } from '../src/middleware/rateLimit.js';
import { signJwtToken } from '../src/utils/auth.js';

function createMockRedis(): Redis {
  return {
    status: 'wait',
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  } as unknown as Redis;
}

const PROD_SECRET = 'prod_strong_hmac_secret_key_for_security_audit_tests_2026!';

describe('Security Audit & Hardening Verification', () => {
  afterEach(() => {
    clearRateLimitBucketsForTests();
    vi.restoreAllMocks();
  });

  it('locks every admin, owner, media, and order-status API (401) even if REQUIRE_ADMIN_AUTH=false in production', async () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      REQUIRE_ADMIN_AUTH: 'false',
      AUTH_SECRET: PROD_SECRET,
      ADMIN_EMAIL: 'boss@printora.in',
      ADMIN_PASSWORD: 'SuperSecretPassword!99',
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
    });

    const mockPrisma = {
      order: { findMany: vi.fn(), findFirst: vi.fn() },
      product: { findMany: vi.fn() },
      coupon: { findMany: vi.fn() },
      storeSetting: { findUnique: vi.fn(), create: vi.fn() },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: prodEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const sensitiveRoutes: Array<{ method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; url: string; payload?: object }> = [
      { method: 'GET', url: '/api/admin/auth' },
      { method: 'GET', url: '/api/v1/admin/overview' },
      { method: 'GET', url: '/api/v1/admin/orders' },
      { method: 'GET', url: '/api/v1/admin/customers' },
      { method: 'GET', url: '/api/v1/admin/coupons' },
      { method: 'GET', url: '/api/v1/admin/feedback-leads' },
      { method: 'GET', url: '/api/v1/admin/analytics' },
      { method: 'GET', url: '/api/v1/admin/system-health' },
      { method: 'GET', url: '/api/v1/admin/settings' },
      { method: 'GET', url: '/api/v1/admin/sync/sources' },
      { method: 'POST', url: '/api/v1/admin/notifications/test', payload: {} },
      { method: 'GET', url: '/api/v1/owner/products' },
      { method: 'GET', url: '/api/v1/catalog/media/products' },
      { method: 'POST', url: '/api/v1/catalog/media/verify-makerworld', payload: {} },
      { method: 'PATCH', url: '/api/v1/orders/11111111-1111-4111-8111-111111111111/status', payload: { status: 'SHIPPED' } },
    ];

    for (const ep of sensitiveRoutes) {
      const res = await app.inject({
        method: ep.method,
        url: ep.url,
        ...(ep.payload ? { payload: ep.payload } : {}),
      });
      expect(res.statusCode, `${ep.method} ${ep.url} must reject unauthenticated callers`).toBe(401);
    }

    // Customer Bearer token must ALSO be rejected with 403 on admin endpoints
    const customerToken = signJwtToken(
      { userId: 'cust-1', email: 'c@example.com', role: 'CUSTOMER' },
      PROD_SECRET
    );
    const forbiddenRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/orders',
      headers: { authorization: `Bearer ${customerToken}` },
    });
    expect(forbiddenRes.statusCode).toBe(403);

    await app.close();
  });

  it('authenticates studio admin via /api/admin/auth with HttpOnly cookie, fails closed if unconfigured, and rate-limits brute force', async () => {
    const unconfiguredEnv = parseEnv({
      NODE_ENV: 'production',
      AUTH_SECRET: PROD_SECRET,
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
    });
    const { app: unconfiguredApp } = await buildApp({
      env: unconfiguredEnv,
      prisma: {} as PrismaClient,
      redis: createMockRedis(),
      logger: false,
    });
    const unconfRes = await unconfiguredApp.inject({
      method: 'POST',
      url: '/api/admin/auth',
      payload: { email: 'admin@printora.in', password: 'anything' },
    });
    expect(unconfRes.statusCode).toBe(503);
    await unconfiguredApp.close();

    clearRateLimitBucketsForTests();

    const env = parseEnv({
      NODE_ENV: 'production',
      AUTH_SECRET: PROD_SECRET,
      ADMIN_EMAIL: 'owner@printora.in',
      ADMIN_PASSWORD: 'StrongAdminPassword#2026',
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
    });
    const mockPrisma = {
      coupon: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const badPass = await app.inject({
      method: 'POST',
      url: '/api/admin/auth',
      payload: { email: 'owner@printora.in', password: 'wrong-password' },
    });
    expect(badPass.statusCode).toBe(401);

    const goodLogin = await app.inject({
      method: 'POST',
      url: '/api/admin/auth',
      payload: { email: 'owner@printora.in', password: 'StrongAdminPassword#2026' },
    });
    expect(goodLogin.statusCode).toBe(200);
    expect(goodLogin.json().authenticated).toBe(true);
    const setCookie = String(goodLogin.headers['set-cookie'] ?? '');
    expect(setCookie).toContain('printora_admin_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Secure');

    const cookiePair = setCookie.split(';')[0];

    const authedSession = await app.inject({
      method: 'GET',
      url: '/api/admin/auth',
      headers: { cookie: cookiePair },
    });
    expect(authedSession.statusCode).toBe(200);

    const authedCoupons = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/coupons',
      headers: { cookie: cookiePair },
    });
    expect(authedCoupons.statusCode).toBe(200);

    // Exhaust login attempts -> expects 429 Too Many Requests
    let hitRateLimit = false;
    for (let i = 0; i < 10; i++) {
      const attempt = await app.inject({
        method: 'POST',
        url: '/api/admin/auth',
        payload: { email: 'owner@printora.in', password: 'wrong' },
      });
      if (attempt.statusCode === 429) {
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);

    await app.close();
  });

  it('rejects forged ₹1 / fake Paid checkout payloads, customWeight downgrades, and mismatched/replayed Razorpay confirmations with 400', async () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      AUTH_SECRET: PROD_SECRET,
      PAYMENT_WEBHOOK_SECRET: PROD_SECRET,
      RAZORPAY_KEY_ID: 'rzp_test_key_123',
      RAZORPAY_KEY_SECRET: 'rzp_test_secret_123',
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
    });

    const userId = '22222222-2222-4222-8222-222222222222';
    const prodId = '33333333-3333-4333-8333-333333333333';
    const addrId = '44444444-4444-4444-8444-444444444444';

    const customerToken = signJwtToken(
      { userId, email: 'buyer@example.com', role: 'CUSTOMER' },
      PROD_SECRET
    );

    const mockPrisma = {
      user: {
        findFirst: vi.fn().mockResolvedValue({
          id: userId,
          permanentlyBanned: false,
          blockedUntil: null,
          isActive: true,
          deletedAt: null,
          lastActiveAt: new Date(),
        }),
      },
      address: {
        findFirst: vi.fn().mockResolvedValue({
          id: addrId,
          userId,
          label: 'Home',
          fullName: 'Buyer',
          phone: '9876543210',
          street: '101 MG Road',
          landmark: null,
          city: 'Pune',
          state: 'Maharashtra',
          pinCode: '411001',
        }),
      },
      cart: { findUnique: vi.fn().mockResolvedValue(null) },
      product: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: prodId,
            name: 'Samurai Figure',
            isAvailable: true,
            isCustomizable: false,
            baseMaterial: 'PLA+',
            sellingPricePaise: 120_000,
            mrpPaise: 150_000,
            printFileName: null,
            printFileUrl: null,
            variants: [{ id: 'v1', sku: 'S1', sizeLabel: 'Standard', colorName: 'Black', material: 'PLA+', sellingPricePaise: 120_000, priceDeltaPaise: 0, inStock: true, sourceProfileId: null }],
            images: [],
            makerworldRef: null,
          },
        ]),
      },
      order: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ord-abc',
          orderNumber: '#PZ777111',
          userId,
          status: 'ORDER_PLACED',
          paymentStatus: 'PENDING',
          paymentMethod: 'UPI',
          totalAmountPaise: 120_000,
          payments: [{ id: 'p-1', providerOrderId: 'order_rzp_real' }],
        }),
      },
      payment: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    // Forged price + paymentStatus:"Paid" in checkout payload -> 400
    const forgedOrder = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${customerToken}` },
      payload: {
        addressId: addrId,
        paymentMethod: 'COD',
        price: 1,
        paymentStatus: 'Paid',
        items: [{ productId: prodId, quantity: 1 }],
      },
    });
    expect(forgedOrder.statusCode).toBe(400);

    // Forged customWeightGrams: 5 on non-customizable ₹1200 product -> 400
    const downgradeAttempt = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${customerToken}` },
      payload: {
        addressId: addrId,
        paymentMethod: 'COD',
        items: [{ productId: prodId, quantity: 1, customWeightGrams: 5 }],
      },
    });
    expect(downgradeAttempt.statusCode).toBe(400);

    // Forged Razorpay ₹1 (100 paise) payment confirm even with valid HMAC signature for wrong amount -> rejected 400
    const validSig = crypto
      .createHmac('sha256', 'rzp_test_secret_123')
      .update('order_rzp_real|pay_forged_1rs')
      .digest('hex');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'pay_forged_1rs',
          amount: 100, // ₹1 instead of ₹1200 (120000 paise)
          currency: 'INR',
          status: 'captured',
          order_id: 'order_rzp_real',
        }),
        { status: 200 }
      )
    );

    const forgedConfirm = await app.inject({
      method: 'POST',
      url: '/api/v1/orders/%23PZ777111/payment/confirm',
      headers: { authorization: `Bearer ${customerToken}` },
      payload: {
        provider: 'razorpay',
        providerOrderId: 'order_rzp_real',
        providerPaymentId: 'pay_forged_1rs',
        signature: validSig,
      },
    });
    expect(forgedConfirm.statusCode).toBe(400);

    // Replayed payment ID already used on another order -> rejected 400
    (mockPrisma.payment.findFirst as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ id: 'other-payment' });
    const replayedConfirm = await app.inject({
      method: 'POST',
      url: '/api/v1/orders/%23PZ777111/payment/confirm',
      headers: { authorization: `Bearer ${customerToken}` },
      payload: {
        provider: 'razorpay',
        providerOrderId: 'order_rzp_real',
        providerPaymentId: 'pay_already_used',
        signature: validSig,
      },
    });
    expect(replayedConfirm.statusCode).toBe(400);

    await app.close();
  });

  it('prevents register enumeration, hides DB error strings on /health/ready, and excludes admin routes from /sitemap.xml', async () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      AUTH_SECRET: PROD_SECRET,
      DATABASE_URL: 'postgresql://postgres:secret@internal-neon-host:5432/print_zilla',
    });

    const mockPrisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432 secret-host')),
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'existing' }),
      },
      product: {
        findMany: vi.fn().mockResolvedValue([{ slug: 'dragon-lamp', updatedAt: new Date() }]),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: prodEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const regEmail = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'taken@example.com', password: 'Password123!', fullName: 'Test User' },
    });
    expect(regEmail.statusCode).toBe(409);
    expect(regEmail.json().error.code).toBe('REGISTRATION_CONFLICT');
    expect(regEmail.json().error.message).not.toMatch(/email/i);

    const readyRes = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(readyRes.statusCode).toBe(503);
    expect(readyRes.body).not.toContain('secret-host');
    expect(readyRes.body).not.toContain('ECONNREFUSED');

    const sitemapRes = await app.inject({ method: 'GET', url: '/sitemap.xml' });
    expect(sitemapRes.statusCode).toBe(200);
    expect(sitemapRes.body).not.toContain('admin');
    expect(sitemapRes.body).not.toContain('manage');

    await app.close();
  });

  it('hides discount code existence/rules from external attackers and rate-limits guessing (429)', async () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      AUTH_SECRET: PROD_SECRET,
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
    });

    const findUnique = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'c-exp',
        code: 'EXPIRED99',
        title: 'Expired VIP',
        discountType: 'PERCENT',
        discountValue: 50,
        minOrderPaise: 0,
        maxDiscountPaise: null,
        maxUses: 10,
        usedCount: 10,
        firstOrderOnly: false,
        isActive: true,
        expiresAt: new Date(Date.now() - 10_000),
      })
      .mockResolvedValue({
        id: 'c-ok',
        code: 'SECRET-VIP88',
        title: 'VIP Discount',
        discountType: 'PERCENT',
        discountValue: 20,
        minOrderPaise: 0,
        maxDiscountPaise: 50_000,
        maxUses: 5,
        usedCount: 0,
        firstOrderOnly: false,
        isActive: true,
        expiresAt: null,
      });

    const mockPrisma = { coupon: { findUnique } } as unknown as PrismaClient;
    const { app } = await buildApp({
      env: prodEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const missingRes = await app.inject({
      method: 'POST',
      url: '/api/v1/coupons/validate',
      payload: { code: 'DOESNOTEXIST', subtotalInr: 1000 },
    });
    const expiredRes = await app.inject({
      method: 'POST',
      url: '/api/v1/coupons/validate',
      payload: { code: 'EXPIRED99', subtotalInr: 1000 },
    });
    expect(missingRes.statusCode).toBe(400);
    expect(expiredRes.statusCode).toBe(400);
    expect(missingRes.json().error.code).toBe('INVALID_COUPON');
    expect(expiredRes.json().error.code).toBe('INVALID_COUPON');
    expect(missingRes.json().error.message).toBe(expiredRes.json().error.message);

    // Valid code strips internal discountType / discountValue
    const validRes = await app.inject({
      method: 'POST',
      url: '/api/v1/coupons/validate',
      payload: { code: 'SECRET-VIP88', subtotalInr: 1000 },
    });
    expect(validRes.statusCode).toBe(200);
    expect(validRes.json().discountType).toBeUndefined();
    expect(validRes.json().discountValue).toBeUndefined();

    // Brute-force guessing triggers 429
    let rateLimited = false;
    for (let i = 0; i < 12; i++) {
      const attempt = await app.inject({
        method: 'POST',
        url: '/api/v1/coupons/validate',
        payload: { code: `GUESS${i}`, subtotalInr: 1000 },
      });
      if (attempt.statusCode === 429) {
        rateLimited = true;
        break;
      }
    }
    expect(rateLimited).toBe(true);
    await app.close();
  });
});
