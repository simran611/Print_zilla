import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Redis } from 'ioredis';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';

describe('Full E-Commerce Backend: Auth, Addresses, Cart, Orders, Payments, Tracking & Custom Print Quotes', () => {
  const prisma = getPrismaClient(process.env.DATABASE_URL);
  const testEmail = `pz-e2e-${Date.now()}@example.com`;
  const testQuoteNumbers: string[] = [];
  const uploadedFiles: string[] = [];
  let createdUserId: string | null = null;
  let guestTokenUsed: string | null = null;

  afterAll(async () => {
    if (testQuoteNumbers.length > 0) {
      const quotes = await prisma.customPrintQuote.findMany({
        where: { quoteNumber: { in: testQuoteNumbers } },
        select: { storedFileKey: true },
      });
      for (const q of quotes) {
        if (q.storedFileKey) uploadedFiles.push(q.storedFileKey);
      }
      await prisma.customPrintQuote.deleteMany({
        where: { quoteNumber: { in: testQuoteNumbers } },
      });
    }
    if (guestTokenUsed) {
      await prisma.cart.deleteMany({ where: { guestToken: guestTokenUsed } });
    }
    if (createdUserId) {
      await prisma.order.deleteMany({ where: { userId: createdUserId } });
      await prisma.user.deleteMany({ where: { id: createdUserId } });
    }
    for (const file of uploadedFiles) {
      await fs
        .unlink(path.resolve(process.cwd(), 'storage', 'custom-models', file))
        .catch(() => {});
    }
    await disconnectPrisma();
  });

  it('completes auth, address management, guest-to-user cart merge, checkout, payment webhook, order tracking, and custom STL quote flow', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL,
      REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6380',
      AUTH_JWT_SECRET: 'test-jwt-secret-12345',
      PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-12345',
    });
    const mockRedis = {
      status: 'ready',
      ping: async () => 'PONG',
      disconnect: () => {},
    } as unknown as Redis;

    const { app } = await buildApp({ env, prisma, redis: mockRedis, logger: false });

    // Pick a published product from DB
    const sampleProduct = await prisma.product.findFirstOrThrow({
      where: { publishStatus: 'PUBLISHED' },
    });

    // 1. Guest adds item to DB cart before logging in
    guestTokenUsed = `guest-${crypto.randomUUID()}`;
    const guestCartRes = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/items',
      headers: { 'x-guest-token': guestTokenUsed },
      payload: {
        productId: sampleProduct.id,
        quantity: 2,
      },
    });
    expect(guestCartRes.statusCode).toBe(201);
    expect(guestCartRes.json().summary.itemCount).toBe(2);

    // 2. User registers + duplicate check + login
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        email: testEmail,
        password: 'StrongPassword123!',
        fullName: 'Aarav Mehta',
        phone: '9876543210',
      },
    });
    expect(regRes.statusCode).toBe(201);
    const { token, user } = regRes.json();
    createdUserId = user.id;
    expect(user.email).toBe(testEmail);
    expect(user.passwordHash).toBeUndefined();

    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        email: testEmail,
        password: 'StrongPassword123!',
        fullName: 'Duplicate User',
      },
    });
    expect(dupRes.statusCode).toBe(409);

    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: testEmail, password: 'WrongPassword' },
    });
    expect(badLogin.statusCode).toBe(401);

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.fullName).toBe('Aarav Mehta');

    // 3. Merge guest cart into authenticated user's cart
    const mergeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/merge',
      headers: { authorization: `Bearer ${token}` },
      payload: { guestToken: guestTokenUsed },
    });
    expect(mergeRes.statusCode).toBe(200);
    expect(mergeRes.json().summary.itemCount).toBe(2);

    // 4. Create shipping address
    const addrRes = await app.inject({
      method: 'POST',
      url: '/api/v1/addresses',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        label: 'Home',
        fullName: 'Aarav Mehta',
        phone: '9876543210',
        street: '14 Marine Drive, Apt 4B',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        isDefault: true,
      },
    });
    expect(addrRes.statusCode).toBe(201);
    const addressId = addrRes.json().address.id;

    // 5. Place order from persisted cart (server-side pricing + stock/cart clear)
    const orderRes = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        addressId,
        paymentMethod: 'UPI',
      },
    });
    expect(orderRes.statusCode).toBe(201);
    const placedOrder = orderRes.json().order;
    expect(placedOrder.orderNumber).toMatch(/^#PZ\d{6}$/);
    expect(placedOrder.paymentStatus).toBe('PENDING');
    expect(placedOrder.items).toHaveLength(1);
    expect(placedOrder.items[0].quantity).toBe(2);

    // Verify cart was cleared automatically after order placement
    const emptyCartRes = await app.inject({
      method: 'GET',
      url: '/api/v1/cart',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(emptyCartRes.json().summary.itemCount).toBe(0);

    // 6. Payment webhook HMAC verification + status transition
    const webhookPayload = {
      orderNumber: placedOrder.orderNumber,
      providerPaymentId: 'pay_rzp_test_001',
      status: 'PAID',
    };
    const badWebhook = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/webhook',
      headers: { 'x-webhook-signature': 'invalid-sig' },
      payload: webhookPayload,
    });
    expect(badWebhook.statusCode).toBe(401);

    const validSig = crypto
      .createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET)
      .update(JSON.stringify(webhookPayload))
      .digest('hex');
    const goodWebhook = await app.inject({
      method: 'POST',
      url: '/api/v1/payments/webhook',
      headers: { 'x-webhook-signature': validSig },
      payload: webhookPayload,
    });
    expect(goodWebhook.statusCode).toBe(200);
    expect(goodWebhook.json().paymentStatus).toBe('PAID');

    // Update order tracking status
    const statusRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/orders/${placedOrder.orderId}/status`,
      payload: {
        status: 'PRINTING',
        trackingNumber: 'BLUEDART-998811',
        courierName: 'BlueDart Express',
      },
    });
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json().order.status).toBe('PRINTING');

    // Track order using orderNumber + last 4 phone digits
    const trackRes = await app.inject({
      method: 'GET',
      url: `/api/v1/orders/track/${encodeURIComponent(placedOrder.orderNumber)}?phone=3210`,
    });
    expect(trackRes.statusCode).toBe(200);
    expect(trackRes.json().order.trackingNumber).toBe('BLUEDART-998811');
    expect(trackRes.json().order.paymentStatus).toBe('PAID');

    // 7. Submit and retrieve custom STL print quote
    const badFormatQuote = await app.inject({
      method: 'POST',
      url: '/api/v1/custom-prints/quotes',
      payload: {
        fileName: 'malware.exe',
        materialId: 'pla',
        colorName: 'Obsidian Black',
        sizeId: 'md',
        quantity: 1,
      },
    });
    expect(badFormatQuote.statusCode).toBe(400);

    const stlContent = Buffer.from('solid test\nendsolid test\n', 'utf8');
    const quoteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/custom-prints/quotes',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        fileName: 'custom-dragon.stl',
        dataBase64: stlContent.toString('base64'),
        materialId: 'silk',
        colorName: 'Metallic Gold',
        sizeId: 'md',
        quantity: 2,
      },
    });
    expect(quoteRes.statusCode).toBe(201);
    const quote = quoteRes.json().quote;
    testQuoteNumbers.push(quote.quoteNumber);
    expect(quote.quoteNumber).toMatch(/^PZ-Q\d{5}$/);
    expect(quote.estimatedTotalInr).toBe(quote.estimatedUnitInr * 2);

    const quoteLookup = await app.inject({
      method: 'GET',
      url: `/api/v1/custom-prints/quotes/${quote.quoteNumber}`,
    });
    expect(quoteLookup.statusCode).toBe(200);
    expect(quoteLookup.json().quote.fileName).toBe('custom-dragon.stl');

    await app.close();
  });
});
