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

describe('Admin Operations Modules: System Health, Chats & Analytics, Feedback & Leads, Partners, Settings', () => {
  it('returns live system health telemetry and clears catalog cache', async () => {
    const mockPrisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      product: { count: vi.fn().mockResolvedValue(221) },
      productImage: { count: vi.fn().mockResolvedValue(42) },
      customPrintQuote: { count: vi.fn().mockResolvedValue(2) },
      productReview: { count: vi.fn().mockResolvedValue(5) },
      catalogSyncLog: {
        findMany: vi.fn().mockResolvedValue([
          {
            status: 'SUCCEEDED',
            startedAt: new Date(),
            finishedAt: new Date(),
            errorMessage: null,
          },
        ]),
        count: vi.fn().mockResolvedValue(0),
      },
      userSession: { count: vi.fn().mockResolvedValue(3) },
      securityViolationLog: { count: vi.fn().mockResolvedValue(0) },
      user: { count: vi.fn().mockResolvedValue(0) },
      chatThread: { count: vi.fn().mockResolvedValue(1) },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const healthRes = await app.inject({ method: 'GET', url: '/api/v1/admin/system-health' });
    expect(healthRes.statusCode).toBe(200);
    const body = healthRes.json();
    expect(body.status).toBe('healthy');
    expect(body.services.postgres.ok).toBe(true);
    expect(body.services.redis.ok).toBe(true);
    expect(body.catalog.publishedProducts).toBe(221);

    const cacheRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/system-health/clear-cache',
    });
    expect(cacheRes.statusCode).toBe(200);
    expect(cacheRes.json().cleared).toBe(true);
    await app.close();
  });

  it('computes store analytics and handles support chats + admin replies', async () => {
    const threadId = '11111111-1111-4111-8111-111111111111';
    const mockPrisma = {
      order: {
        findMany: vi.fn().mockResolvedValue([
          {
            status: 'DELIVERED',
            paymentStatus: 'PAID',
            paymentMethod: 'UPI',
            totalAmountPaise: 90000,
            createdAt: new Date(),
            items: [{ productId: 'p1', productNameSnapshot: 'Gridfinity Organizer', quantity: 2, unitPricePaise: 45000 }],
          },
        ]),
      },
      customPrintQuote: {
        findMany: vi.fn().mockResolvedValue([
          { status: 'COMPLETED', estimatedTotalPaise: 50000, createdAt: new Date() },
        ]),
      },
      user: {
        findMany: vi.fn().mockResolvedValue([{ id: 'u1', _count: { orders: 2 } }]),
      },
      productReview: {
        findMany: vi.fn().mockResolvedValue([{ rating: 5 }]),
      },
      chatThread: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: threadId,
            customerName: 'Aarav',
            customerPhone: '+919999999999',
            customerEmail: null,
            subject: 'PLA color option',
            channel: 'WEB_CHAT',
            status: 'OPEN',
            unreadAdminCount: 1,
            lastMessageAt: new Date(),
            createdAt: new Date(),
            messages: [{ body: 'Do you have silk gold?' }],
            _count: { messages: 1 },
          },
        ]),
        findUnique: vi.fn().mockResolvedValue({
          id: threadId,
          customerName: 'Aarav',
          customerPhone: '+919999999999',
          customerEmail: null,
          subject: 'PLA color option',
          channel: 'WEB_CHAT',
          status: 'OPEN',
          unreadAdminCount: 1,
          lastMessageAt: new Date(),
          createdAt: new Date(),
          messages: [
            {
              id: 'm1',
              senderType: 'CUSTOMER',
              senderName: 'Aarav',
              body: 'Do you have silk gold?',
              createdAt: new Date(),
            },
          ],
        }),
        update: vi.fn().mockResolvedValue({ id: threadId, status: 'OPEN', subject: 'PLA color option' }),
      },
      chatMessage: {
        create: vi.fn().mockResolvedValue({
          id: 'm2',
          senderType: 'ADMIN',
          senderName: 'Print Zilla Studio',
          body: 'Yes, Silk Champagne Gold is in stock!',
          createdAt: new Date(),
        }),
      },
      partnerLink: {
        findMany: vi.fn().mockResolvedValue([
          { clicksCount: 12, conversionsCount: 2, totalSalesPaise: 180000, totalCommissionPaise: 18000 },
        ]),
      },
      category: {
        findMany: vi.fn().mockResolvedValue([
          { slug: 'desk-accessories', name: 'Desk Accessories', _count: { products: 45 } },
        ]),
      },
      $transaction: vi.fn().mockImplementation(async (ops) => {
        if (Array.isArray(ops)) return Promise.all(ops);
        return ops;
      }),
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const analyticsRes = await app.inject({ method: 'GET', url: '/api/v1/admin/analytics?days=14' });
    expect(analyticsRes.statusCode).toBe(200);
    const analytics = analyticsRes.json();
    expect(analytics.summary.revenueInr).toBe(900);
    expect(analytics.summary.repeatRatePercent).toBe(100);
    expect(analytics.topProducts[0].name).toBe('Gridfinity Organizer');

    const replyRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/chats/${threadId}/messages`,
      payload: { body: 'Yes, Silk Champagne Gold is in stock!' },
    });
    expect(replyRes.statusCode).toBe(201);
    expect(replyRes.json().message.senderType).toBe('ADMIN');
    await app.close();
  });

  it('manages feedback leads, partner referral links/payouts, and store settings', async () => {
    const partnerId = '22222222-2222-4222-8222-222222222222';
    const leadId = '33333333-3333-4333-8333-333333333333';
    const baseSetting = {
      id: 'default',
      storeName: 'Print Zilla',
      supportEmail: 'concierge@printzilla.in',
      supportPhone: '+91 22 4890 1122',
      announcementEnabled: true,
      announcementText: 'Free shipping',
      dispatchPromiseText: '24h dispatch',
      pricePerGramPaise: 500,
      freeShippingThresholdPaise: 99900,
      standardDeliveryFeePaise: 7900,
      customQuoteBasePaise: 14900,
      codEnabled: true,
      upiEnabled: true,
      cardEnabled: true,
      autoSyncEnabled: true,
      makerworldOnlyMode: true,
      defaultSyncLimit: 24,
      maintenanceMode: false,
      orderAlertEmail: 'ops@printzilla.in',
      lowRatingAlertThreshold: 3,
      updatedAt: new Date(),
    };

    const mockPrisma = {
      feedbackLead: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({
          id: leadId,
          type: 'BULK_INQUIRY',
          name: 'Riya',
          phone: '+919876543210',
          email: null,
          companyOrCity: 'Pune',
          subject: '50 trophy models',
          message: 'Need quote by Friday',
          rating: null,
          sourcePage: '/info/contact',
          status: 'NEW',
          adminNotes: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      },
      productReview: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      partnerLink: {
        findUnique: vi.fn().mockImplementation(({ where }) => {
          if (where.id === partnerId) {
            return Promise.resolve({
              id: partnerId,
              code: 'CREATOR10',
              totalCommissionPaise: 50000,
              paidCommissionPaise: 10000,
            });
          }
          return Promise.resolve(null);
        }),
        findFirst: vi.fn().mockResolvedValue({
          id: partnerId,
          code: 'CREATOR10',
          partnerName: 'Maker Studio',
          customerDiscountPercent: 5,
        }),
        create: vi.fn().mockResolvedValue({
          id: partnerId,
          partnerName: 'Maker Studio',
          code: 'CREATOR10',
        }),
        update: vi.fn().mockResolvedValue({
          id: partnerId,
          totalCommissionPaise: 50000,
          paidCommissionPaise: 30000,
        }),
      },
      storeSetting: {
        findUnique: vi.fn().mockResolvedValue(baseSetting),
        update: vi.fn().mockResolvedValue({ ...baseSetting, pricePerGramPaise: 600 }),
      },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const leadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: {
        type: 'BULK_INQUIRY',
        name: 'Riya',
        subject: '50 trophy models',
        message: 'Need quote by Friday',
      },
    });
    expect(leadRes.statusCode).toBe(201);
    expect(leadRes.json().submitted).toBe(true);

    const trackRes = await app.inject({
      method: 'POST',
      url: '/api/v1/partners/track',
      payload: { code: 'creator10' },
    });
    expect(trackRes.statusCode).toBe(200);
    expect(trackRes.json().tracked).toBe(true);

    const payoutRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/partners/${partnerId}/payout`,
      payload: { amountInr: 200 },
    });
    expect(payoutRes.statusCode).toBe(200);
    expect(payoutRes.json().paidOutInr).toBe(300);
    expect(payoutRes.json().pendingPayoutInr).toBe(200);

    const settingsRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/admin/settings',
      payload: { pricePerGramInr: 6 },
    });
    expect(settingsRes.statusCode).toBe(200);
    expect(settingsRes.json().settings.pricePerGramInr).toBe(6);

    await app.close();
  });

  it('computes Neon, Vercel, GitHub quota telemetry and flags critical pre-breakage warnings', async () => {
    const nineHundredMb = 900 * 1024 * 1024;
    const mockPrisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ db_bytes: BigInt(nineHundredMb) }])
        .mockResolvedValueOnce([
          {
            table_name: 'products',
            total_bytes: BigInt(400 * 1024 * 1024),
            live_rows: BigInt(40000),
            dead_rows: BigInt(0),
          },
        ]),
      product: { count: vi.fn().mockResolvedValue(10) },
      productImage: { count: vi.fn().mockResolvedValue(10) },
      customPrintQuote: { count: vi.fn().mockResolvedValue(0) },
      productReview: { count: vi.fn().mockResolvedValue(0) },
      catalogSyncLog: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
      userSession: { count: vi.fn().mockResolvedValue(1) },
      securityViolationLog: { count: vi.fn().mockResolvedValue(0) },
      user: { count: vi.fn().mockResolvedValue(0) },
      chatThread: { count: vi.fn().mockResolvedValue(0) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 0 }) },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: parseEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
        REDIS_URL: '',
        REQUIRE_ADMIN_AUTH: 'false',
        NEON_STORAGE_LIMIT_MB: '1024',
      }),
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/system-health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('critical');
    expect(body.platforms.neon.usedMb).toBe(900);
    expect(body.platforms.neon.remainingMb).toBe(124);
    expect(body.platforms.neon.status).toBe('critical');
    expect(body.platforms.neon.topTables[0].tableName).toBe('products');
    expect(body.platforms.firestore.limitMb).toBe(1024);
    expect(body.platforms.vercel.maxDurationSeconds).toBe(30);
    expect(body.platforms.github.repo).toBe('simran611/Print_zilla');
    expect(body.warnings.some((w: { id: string }) => w.id === 'neon-storage-critical')).toBe(true);

    await app.close();
  });
});
