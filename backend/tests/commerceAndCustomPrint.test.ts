import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Redis } from 'ioredis';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';

describe('Full E-Commerce Backend: Soft Deletes, Login Gating, Phone OTP, 6-Month Device Sessions, Tamper Bans & Notifications', () => {
  const prisma = getPrismaClient(process.env.DATABASE_URL);
  const testPhone = `+9198${String(Date.now()).slice(-8)}`;
  const testEmail = `pz-e2e-${Date.now()}@example.com`;
  const testQuoteNumbers: string[] = [];
  const uploadedFiles: string[] = [];
  const createdUserIds: string[] = [];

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
    await prisma.phoneOtp.deleteMany({ where: { phone: testPhone } });
    if (createdUserIds.length > 0) {
      await prisma.order.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    for (const file of uploadedFiles) {
      await fs
        .unlink(path.resolve(process.cwd(), 'storage', 'custom-models', file))
        .catch(() => {});
    }
    await disconnectPrisma();
  });

  it('requires login before adding to cart, buying, or custom quoting; supports OTP signup with skippable address, soft delete, notifications, and 6-month device sessions', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: process.env.DATABASE_URL,
      REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6380',
      AUTH_JWT_SECRET: 'test-jwt-secret-12345',
      PAYMENT_WEBHOOK_SECRET: 'test-webhook-secret-12345',
      SMS_PROVIDER: 'console',
    });
    const mockRedis = {
      status: 'ready',
      ping: async () => 'PONG',
      disconnect: () => {},
    } as unknown as Redis;

    const { app } = await buildApp({ env, prisma, redis: mockRedis, logger: false });

    const sampleProduct = await prisma.product.findFirstOrThrow({
      where: { publishStatus: 'PUBLISHED', deletedAt: null },
    });

    // 1. Users CAN browse products & manage a guest cart without login, while custom quote & checkout still require login
    const browseRes = await app.inject({ method: 'GET', url: '/api/v1/products?limit=2' });
    expect(browseRes.statusCode).toBe(200);

    const guestToken = `guest-${Date.now()}-test`;
    const guestCartRes = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/items',
      headers: { 'x-guest-token': guestToken },
      payload: { productId: sampleProduct.id, quantity: 1 },
    });
    expect(guestCartRes.statusCode).toBe(201);
    expect(guestCartRes.json().summary.itemCount).toBe(1);

    const anonQuoteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/custom-prints/quotes',
      payload: {
        fileName: 'model.stl',
        materialId: 'pla',
        colorName: 'Obsidian Black',
        sizeId: 'md',
        quantity: 1,
      },
    });
    expect(anonQuoteRes.statusCode).toBe(401);

    // 2. Request Phone OTP & verify signup WITH skipped address + persistent 6-month device session
    const otpReq = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      payload: { phone: testPhone, purpose: 'REGISTER' },
    });
    expect(otpReq.statusCode).toBe(200);
    const devOtp = otpReq.json().devOtp;
    expect(devOtp).toMatch(/^\d{6}$/);

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/verify',
      payload: {
        phone: testPhone,
        otp: devOtp,
        fullName: 'Aarav OTP User',
        email: testEmail,
        password: 'StrongPassword123!',
        address: null, // Explicitly skipped!
        deviceId: 'device-browser-001',
        deviceName: 'Chrome Windows',
      },
    });
    expect(verifyRes.statusCode).toBe(201);
    const { token, user, addresses, sessionExpiresAt } = verifyRes.json();
    createdUserIds.push(user.id);
    expect(user.phoneVerified).toBe(true);
    expect(addresses).toEqual([]);

    // Confirm password was hashed and session is valid for ~180 days (6 months)
    const dbUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(dbUser.passwordHash).toContain(':');
    expect(dbUser.passwordHash).not.toContain('StrongPassword123!');
    const daysValid = (new Date(sessionExpiresAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    expect(daysValid).toBeGreaterThan(175);

    // 3. Add address later & test soft delete of address
    const addrRes1 = await app.inject({
      method: 'POST',
      url: '/api/v1/addresses',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        label: 'Work',
        fullName: 'Aarav OTP User',
        phone: testPhone,
        street: '101 BKC Tower',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400051',
        isDefault: true,
      },
    });
    expect(addrRes1.statusCode).toBe(201);
    const workAddressId = addrRes1.json().address.id;

    const delAddrRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/addresses/${workAddressId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(delAddrRes.statusCode).toBe(200);
    expect(delAddrRes.json().softDeleted).toBe(true);
    const softDeletedAddr = await prisma.address.findUniqueOrThrow({ where: { id: workAddressId } });
    expect(softDeletedAddr.deletedAt).not.toBeNull();

    // Add active Home address for checkout
    const addrRes2 = await app.inject({
      method: 'POST',
      url: '/api/v1/addresses',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        label: 'Home',
        fullName: 'Aarav OTP User',
        phone: testPhone,
        street: '14 Marine Drive, Apt 4B',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
        isDefault: true,
      },
    });
    const homeAddressId = addrRes2.json().address.id;

    // 4. Merge guest cart into authenticated user cart, add item, verify notifications & place order
    const mergeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/merge',
      headers: { authorization: `Bearer ${token}`, 'x-guest-token': guestToken },
      payload: {},
    });
    expect(mergeRes.statusCode).toBe(200);
    expect(mergeRes.json().summary.itemCount).toBe(1);

    const cartAddRes = await app.inject({
      method: 'POST',
      url: '/api/v1/cart/items',
      headers: { authorization: `Bearer ${token}` },
      payload: { productId: sampleProduct.id, quantity: 1 },
    });
    expect(cartAddRes.statusCode).toBe(201);
    expect(cartAddRes.json().summary.itemCount).toBe(2);

    const orderRes = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${token}` },
      payload: { addressId: homeAddressId, paymentMethod: 'UPI' },
    });
    expect(orderRes.statusCode).toBe(201);
    const placedOrder = orderRes.json().order;

    // Notifications created automatically (welcome + order placed)
    const notifRes = await app.inject({
      method: 'GET',
      url: '/api/v1/notifications',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(notifRes.statusCode).toBe(200);
    expect(notifRes.json().items.length).toBeGreaterThanOrEqual(2);
    expect(notifRes.json().unreadCount).toBeGreaterThanOrEqual(2);

    // Custom STL quote works while logged in and supports soft delete
    const stlBuf = Buffer.from('solid demo\nendsolid demo\n', 'utf8');
    const quoteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/custom-prints/quotes',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        fileName: 'custom-case.stl',
        dataBase64: stlBuf.toString('base64'),
        materialId: 'silk',
        colorName: 'Metallic Gold',
        sizeId: 'md',
        quantity: 1,
      },
    });
    expect(quoteRes.statusCode).toBe(201);
    const qNum = quoteRes.json().quote.quoteNumber;
    testQuoteNumbers.push(qNum);

    const delQuoteRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/custom-prints/quotes/${qNum}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(delQuoteRes.statusCode).toBe(200);
    expect(delQuoteRes.json().softDeleted).toBe(true);
    const softDeletedQuote = await prisma.customPrintQuote.findUniqueOrThrow({
      where: { quoteNumber: qNum },
    });
    expect(softDeletedQuote.deletedAt).not.toBeNull();

    // Soft delete order row (still preserved in DB!)
    const delOrderRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/orders/${placedOrder.orderId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(delOrderRes.statusCode).toBe(200);
    expect(delOrderRes.json().softDeleted).toBe(true);

    // 5. Simulate 6-month inactivity expiration on session -> forces login again
    const staleSession = await prisma.userSession.findFirstOrThrow({
      where: { userId: user.id, revokedAt: null },
    });
    await prisma.userSession.update({
      where: { id: staleSession.id },
      data: { lastActiveAt: new Date(Date.now() - 190 * 24 * 60 * 60 * 1000) },
    });
    const expiredMe = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(expiredMe.statusCode).toBe(401);
    expect(expiredMe.json().error.code).toBe('SESSION_INACTIVE_EXPIRED');

    // Re-login cleanly on device -> creates fresh 6-month session
    const relogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        emailOrPhone: testPhone,
        password: 'StrongPassword123!',
        deviceId: 'device-browser-001',
      },
    });
    expect(relogin.statusCode).toBe(200);
    const freshToken = relogin.json().token;

    // 6. Security Tampering Enforcement: 1st strike -> 30-day block; 2nd strike -> permanent ban
    const tamper1 = await app.inject({
      method: 'PATCH',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${freshToken}` },
      payload: { role: 'SUPER_ADMIN', fullName: 'Hacker' },
    });
    expect(tamper1.statusCode).toBe(403);
    expect(tamper1.json().error.code).toBe('ACCOUNT_TEMPORARILY_BLOCKED');

    // Even trying to log back in during the 1-month block fails
    const blockedLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { emailOrPhone: testEmail, password: 'StrongPassword123!' },
    });
    expect(blockedLogin.statusCode).toBe(403);
    expect(blockedLogin.json().error.code).toBe('ACCOUNT_TEMPORARILY_BLOCKED');

    // Fast-forward 31 days after 1st block expires, user logs in and tries tampering AGAIN -> PERMANENT BAN!
    await prisma.user.update({
      where: { id: user.id },
      data: { blockedUntil: new Date(Date.now() - 60_000) },
    });
    const afterMonthLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { emailOrPhone: testEmail, password: 'StrongPassword123!' },
    });
    expect(afterMonthLogin.statusCode).toBe(200);
    const secondSessionToken = afterMonthLogin.json().token;

    const tamper2 = await app.inject({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { authorization: `Bearer ${secondSessionToken}` },
      payload: {
        addressId: homeAddressId,
        paymentMethod: 'UPI',
        totalAmountPaise: 100, // tampered price!
      },
    });
    expect(tamper2.statusCode).toBe(403);
    expect(tamper2.json().error.code).toBe('ACCOUNT_PERMANENTLY_BANNED');

    const permBannedLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { emailOrPhone: testEmail, password: 'StrongPassword123!' },
    });
    expect(permBannedLogin.statusCode).toBe(403);
    expect(permBannedLogin.json().error.code).toBe('ACCOUNT_PERMANENTLY_BANNED');

    await app.close();
  });
});
