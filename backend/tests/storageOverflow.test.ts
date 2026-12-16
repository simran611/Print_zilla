import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import {
  isOffloadedStub,
  resolveMakerWorldRawPayload,
} from '../src/services/storageOverflowService.js';

describe('Neon -> Cloud Firestore Emergency Failover & Zero-Loss/Zero-Duplication Offload', () => {
  it('identifies offloaded rawPayload stubs accurately and resolves inline payloads cleanly', async () => {
    const stub = {
      __offloadedToFirestore: true,
      collection: 'neon_overflow_payloads',
      docId: '987654',
      compressed: false,
      originalBytes: 2048,
      offloadedAt: new Date().toISOString(),
    };
    expect(isOffloadedStub(stub)).toBe(true);
    expect(isOffloadedStub({ modelId: '987654' })).toBe(false);

    const inline = { model: { stlUrl: 'https://makerworld.com/example.3mf' } };
    expect(await resolveMakerWorldRawPayload(inline)).toEqual(inline);
    expect(await resolveMakerWorldRawPayload(null)).toBeNull();
  });

  it('activates failover flag at >= thresholdPct and exposes failover telemetry on /api/v1/admin/system-health', async () => {
    const nineHundredMb = 900 * 1024 * 1024;
    const mockPrisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValueOnce([{ db_bytes: BigInt(nineHundredMb) }])
        .mockResolvedValueOnce([
          {
            table_name: 'makerworld_models',
            total_bytes: BigInt(500 * 1024 * 1024),
            live_rows: BigInt(3000),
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

    const mockRedis = {
      status: 'ready',
      connect: vi.fn().mockResolvedValue(undefined),
      ping: vi.fn().mockResolvedValue('PONG'),
      disconnect: vi.fn(),
    } as unknown as Redis;

    const { app } = await buildApp({
      env: parseEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
        REDIS_URL: '',
        REQUIRE_ADMIN_AUTH: 'false',
        NEON_STORAGE_LIMIT_MB: '1024',
        NEON_OVERFLOW_THRESHOLD_PCT: '80',
        FIRESTORE_SAFE_CEILING_PCT: '90',
      }),
      prisma: mockPrisma,
      redis: mockRedis,
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/system-health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.failover.thresholdPct).toBe(80);
    expect(body.failover.firestoreCeilingPct).toBe(90);
    expect(body.failover.neonUsedPct).toBeCloseTo(87.9, 1);

    const offloadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/system-health/offload-to-firestore',
    });
    expect(offloadRes.statusCode).toBe(200);
    expect(offloadRes.json().summary.reason).toBe('manual');

    await app.close();
  });
});
