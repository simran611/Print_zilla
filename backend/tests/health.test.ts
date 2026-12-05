import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { AppError } from '../src/middleware/errorHandler.js';

const testEnv = parseEnv({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
  REDIS_URL: 'redis://127.0.0.1:6379',
});

function createMockDeps(options: { dbOk: boolean; redisOk: boolean }) {
  const mockPrisma = {
    $queryRaw: options.dbOk
      ? vi.fn().mockResolvedValue([{ '?column?': 1 }])
      : vi.fn().mockRejectedValue(new Error('DB connection refused')),
  } as unknown as PrismaClient;

  const mockRedis = {
    status: 'ready',
    connect: vi.fn().mockResolvedValue(undefined),
    ping: options.redisOk
      ? vi.fn().mockResolvedValue('PONG')
      : vi.fn().mockRejectedValue(new Error('Redis connection refused')),
    disconnect: vi.fn(),
  } as unknown as Redis;

  return { mockPrisma, mockRedis };
}

describe('Health & Error Handling Routes', () => {
  it('GET /health returns 200 ok', async () => {
    const { mockPrisma, mockRedis } = createMockDeps({ dbOk: true, redisOk: true });
    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: mockRedis,
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('print-zilla-backend');
    expect(body.environment).toBe('test');
    await app.close();
  });

  it('GET /health/ready returns 200 when PostgreSQL and Redis are healthy', async () => {
    const { mockPrisma, mockRedis } = createMockDeps({ dbOk: true, redisOk: true });
    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: mockRedis,
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('ready');
    expect(body.checks.postgres.ok).toBe(true);
    expect(body.checks.redis.ok).toBe(true);
    await app.close();
  });

  it('GET /health/ready returns 503 degraded when PostgreSQL is unreachable', async () => {
    const { mockPrisma, mockRedis } = createMockDeps({ dbOk: false, redisOk: true });
    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: mockRedis,
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(503);
    const body = res.json();
    expect(body.status).toBe('degraded');
    expect(body.checks.postgres.ok).toBe(false);
    expect(body.checks.postgres.error).toContain('DB connection refused');
    expect(body.checks.redis.ok).toBe(true);
    await app.close();
  });

  it('returns structured 404 JSON on unknown routes', async () => {
    const { mockPrisma, mockRedis } = createMockDeps({ dbOk: true, redisOk: true });
    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: mockRedis,
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/nonexistent-endpoint' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('ROUTE_NOT_FOUND');
    await app.close();
  });

  it('formats ZodError and AppError consistently via globalErrorHandler', async () => {
    const { mockPrisma, mockRedis } = createMockDeps({ dbOk: true, redisOk: true });
    const { app } = await buildApp({
      env: testEnv,
      prisma: mockPrisma,
      redis: mockRedis,
      logger: false,
    });

    app.get('/test-zod', async () => {
      z.object({ count: z.number().min(1) }).parse({ count: 0 });
    });

    app.get('/test-app-err', async () => {
      throw new AppError('Custom business rejection', 422, 'UNPROCESSABLE');
    });

    const zodRes = await app.inject({ method: 'GET', url: '/test-zod' });
    expect(zodRes.statusCode).toBe(400);
    expect(zodRes.json().error.code).toBe('VALIDATION_ERROR');

    const appErrRes = await app.inject({ method: 'GET', url: '/test-app-err' });
    expect(appErrRes.statusCode).toBe(422);
    expect(appErrRes.json().error).toEqual({
      code: 'UNPROCESSABLE',
      message: 'Custom business rejection',
    });

    await app.close();
  });
});
