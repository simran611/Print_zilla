import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';

function createMockRedis(): Redis {
  return {
    status: 'ready',
    connect: vi.fn().mockResolvedValue(undefined),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  } as unknown as Redis;
}

describe('Phone OTP Delivery Modes', () => {
  it('never leaks devOtp or account existence when NODE_ENV=production', async () => {
    const prodConsoleEnv = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      REDIS_URL: 'redis://127.0.0.1:6379',
      SMS_PROVIDER: 'console',
    });

    const mockPrisma = {
      phoneOtp: { create: vi.fn().mockResolvedValue({ id: 'otp-1' }) },
      user: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: prodConsoleEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      payload: { phone: '9876543210' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.sent).toBe(true);
    expect(body.deliveryMode).toBe('sms');
    expect(body.devOtp).toBeUndefined();
    expect(body.isExistingUser).toBeUndefined();
    expect(body.phone).toBe('+919876543210');
    await app.close();
  });

  it('rejects missing Twilio credentials clearly instead of pretending SMS succeeded', async () => {
    const twilioEnv = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      REDIS_URL: 'redis://127.0.0.1:6379',
      SMS_PROVIDER: 'twilio',
    });

    const mockPrisma = {
      phoneOtp: { create: vi.fn().mockResolvedValue({ id: 'otp-2' }) },
      user: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaClient;

    const { app } = await buildApp({
      env: twilioEnv,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      payload: { phone: '9876543210' },
    });

    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('SMS_GATEWAY_NOT_CONFIGURED');
    await app.close();
  });
});
