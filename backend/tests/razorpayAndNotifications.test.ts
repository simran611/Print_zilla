import crypto from 'node:crypto';
import { describe, expect, it, vi, afterEach } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import {
  getRazorpayMode,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../src/services/razorpayService.js';

describe('Razorpay Gateway & Notification Config', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('verifies Razorpay payment and webhook HMAC signatures using timing-safe comparison', () => {
    const keySecret = 'rzp_test_secret_12345';
    const orderId = 'order_Test123';
    const paymentId = 'pay_Test456';
    const validSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      verifyRazorpayPaymentSignature({
        keySecret,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
      })
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        keySecret,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: `${validSig.slice(0, -1)}x`,
      })
    ).toBe(false);

    const webhookSecret = 'whsec_test_999';
    const rawBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } });
    const validHookSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    expect(
      verifyRazorpayWebhookSignature({
        webhookSecret,
        rawBody,
        signature: validHookSig,
      })
    ).toBe(true);

    expect(
      verifyRazorpayWebhookSignature({
        webhookSecret,
        rawBody: rawBody + ' ',
        signature: validHookSig,
      })
    ).toBe(false);
  });

  it('detects Razorpay gateway mode accurately from keyId & keySecret', () => {
    expect(getRazorpayMode({})).toBe('sandbox');
    expect(getRazorpayMode({ keyId: 'rzp_test_abc', keySecret: 'sec_123' })).toBe('test');
    expect(getRazorpayMode({ keyId: 'rzp_live_xyz', keySecret: 'sec_123' })).toBe('live');
  });

  it('exposes public gateway config via GET /api/v1/payments/gateway-config without leaking secrets', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      RAZORPAY_KEY_ID: 'rzp_test_public_only',
      RAZORPAY_KEY_SECRET: 'super_secret_must_never_leak',
      VAPID_PUBLIC_KEY: 'vapid_pub_123',
      VAPID_PRIVATE_KEY: 'vapid_priv_secret',
      SMS_PROVIDER: 'fast2sms',
      FAST2SMS_API_KEY: 'fast2sms_secret',
      RESEND_API_KEY: 're_secret_123',
    });

    const mockPrisma = {} as PrismaClient;
    const mockRedis = { status: 'ready', disconnect: vi.fn() } as unknown as Redis;
    const { app } = await buildApp({ env, prisma: mockPrisma, redis: mockRedis, logger: false });

    const res = await app.inject({ method: 'GET', url: '/api/v1/payments/gateway-config' });
    expect(res.statusCode).toBe(200);
    const raw = res.body;
    expect(raw).not.toContain('super_secret_must_never_leak');
    expect(raw).not.toContain('vapid_priv_secret');
    expect(raw).not.toContain('fast2sms_secret');
    expect(raw).not.toContain('re_secret_123');

    const body = res.json();
    expect(body.razorpay).toEqual({
      enabled: true,
      mode: 'test',
      keyId: 'rzp_test_public_only',
    });
    expect(body.notifications).toEqual({
      webPushEnabled: true,
      vapidPublicKey: 'vapid_pub_123',
      smsProvider: 'fast2sms',
      smsConfigured: true,
      emailConfigured: true,
    });
    await app.close();
  });

  it('validates Razorpay webhook signature and rejects tampered webhook calls', async () => {
    const webhookSecret = 'rzp_wh_secret_abc';
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      RAZORPAY_WEBHOOK_SECRET: webhookSecret,
    });

    const paymentUpdate = vi.fn().mockResolvedValue({});
    const orderUpdate = vi.fn().mockResolvedValue({});
    const cartClear = vi.fn().mockResolvedValue({ count: 1 });
    const notifCreate = vi.fn().mockResolvedValue({ id: 'notif-1', title: 't', body: 'b', type: 'PAYMENT_PAID', linkUrl: '/track-order' });

    const mockPrisma = {
      payment: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'pay-row-1',
          order: { id: 'ord-1', orderNumber: '#PZ9991', userId: 'usr-1' },
        }),
        update: paymentUpdate,
      },
      order: { update: orderUpdate },
      cartItem: { updateMany: cartClear },
      notification: { create: notifCreate, update: vi.fn() },
      pushSubscription: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaClient;

    const mockRedis = { status: 'ready', disconnect: vi.fn() } as unknown as Redis;
    const { app } = await buildApp({ env, prisma: mockPrisma, redis: mockRedis, logger: false });

    const payloadStr = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_live_1',
            order_id: 'order_rzp_live_1',
          },
        },
      },
    });

    const badRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/razorpay/webhook',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': 'invalid_sig',
      },
      payload: payloadStr,
    });
    expect(badRes.statusCode).toBe(401);

    const goodSig = crypto.createHmac('sha256', webhookSecret).update(payloadStr).digest('hex');
    const goodRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/razorpay/webhook',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': goodSig,
      },
      payload: payloadStr,
    });
    expect(goodRes.statusCode).toBe(200);
    expect(goodRes.json()).toEqual({
      received: true,
      event: 'payment.captured',
      orderNumber: '#PZ9991',
      paymentStatus: 'PAID',
    });
    expect(orderUpdate).toHaveBeenCalledWith({
      where: { id: 'ord-1' },
      data: { paymentStatus: 'PAID' },
    });
    await app.close();
  });

  it('validates /api/create-order minimum amount (100 paise) and /api/verify-payment signatures', async () => {
    const keySecret = 'rzp_test_verify_sec_999';
    const jwtSecret = 'test_jwt_secret_for_razorpay_compat_routes_123';
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      AUTH_JWT_SECRET: jwtSecret,
      RAZORPAY_KEY_ID: 'rzp_test_verify_id_999',
      RAZORPAY_KEY_SECRET: keySecret,
    });

    const userId = '66666666-6666-4666-8666-666666666666';
    const { signJwtToken } = await import('../src/utils/auth.js');
    const token = signJwtToken(
      { userId, email: 'pay@printora.in', role: 'CUSTOMER' },
      jwtSecret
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
      payment: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaClient;

    const mockRedis = { status: 'wait', disconnect: vi.fn() } as unknown as Redis;
    const { app } = await buildApp({ env, prisma: mockPrisma, redis: mockRedis, logger: false });

    // Unauthenticated create-order -> 401
    const unauth = await app.inject({
      method: 'POST',
      url: '/api/create-order',
      payload: { amount: 5000 },
    });
    expect(unauth.statusCode).toBe(401);

    // Below minimum 100 paise -> 400
    const lowAmt = await app.inject({
      method: 'POST',
      url: '/api/create-order',
      headers: { authorization: `Bearer ${token}` },
      payload: { amount: 50 },
    });
    expect(lowAmt.statusCode).toBe(400);

    // Missing verify fields -> 400
    const missingVerify = await app.inject({
      method: 'POST',
      url: '/api/verify-payment',
      payload: { razorpay_order_id: 'order_1' },
    });
    expect(missingVerify.statusCode).toBe(400);

    // Signature mismatch -> 400
    const badSig = await app.inject({
      method: 'POST',
      url: '/api/verify-payment',
      payload: {
        razorpay_order_id: 'order_test_1',
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: 'invalid_sig',
      },
    });
    expect(badSig.statusCode).toBe(400);

    // Valid HMAC-SHA256 signature -> 200
    const goodSig = crypto
      .createHmac('sha256', keySecret)
      .update('order_test_1|pay_test_1')
      .digest('hex');
    const goodVerify = await app.inject({
      method: 'POST',
      url: '/api/verify-payment',
      payload: {
        razorpay_order_id: 'order_test_1',
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: goodSig,
      },
    });
    expect(goodVerify.statusCode).toBe(200);
    expect(goodVerify.json()).toEqual({
      verified: true,
      orderId: 'order_test_1',
      paymentId: 'pay_test_1',
    });

    await app.close();
  });
});
