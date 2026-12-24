import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('Google OAuth Redirect Sign-In Flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports enabled and redirectEnabled in GET /api/v1/auth/google/config', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      REDIS_URL: 'redis://127.0.0.1:6379',
      GOOGLE_CLIENT_ID: '12345-test.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'gocspx-test-secret',
    });

    const { app } = await buildApp({
      env,
      prisma: {} as PrismaClient,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({ method: 'GET', url: '/api/v1/auth/google/config' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      enabled: true,
      clientId: '12345-test.apps.googleusercontent.com',
      redirectEnabled: true,
    });

    await app.close();
  });

  it('exchanges Google authorization code for id_token and creates user session', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      REDIS_URL: 'redis://127.0.0.1:6379',
      GOOGLE_CLIENT_ID: '12345-test.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'gocspx-test-secret',
    });

    const mockPrisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({
          id: 'user-google-1',
          email: 'customer@gmail.com',
          fullName: 'Google Customer',
          phone: null,
          phoneVerified: false,
          role: 'CUSTOMER',
          tier: 'Standard',
          rewardPoints: 0,
          permanentlyBanned: false,
          blockedUntil: null,
          isActive: true,
          deletedAt: null,
          createdAt: new Date(),
          addresses: [],
        }),
      },
      userSession: {
        create: vi.fn().mockResolvedValue({ id: 'sess-g-1' }),
      },
    } as unknown as PrismaClient;

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id_token: 'mock.id.token.value.1234567890' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            aud: '12345-test.apps.googleusercontent.com',
            email: 'customer@gmail.com',
            name: 'Google Customer',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

    const { app } = await buildApp({
      env,
      prisma: mockPrisma,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/google',
      payload: {
        code: '4/0A_mock_auth_code_123456',
        redirectUri: 'https://print-zilla.vercel.app/account',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.json().token).toBeTruthy();
    expect(res.json().user).toMatchObject({
      email: 'customer@gmail.com',
      fullName: 'Google Customer',
    });

    await app.close();
  });

  it('rejects code exchange when GOOGLE_CLIENT_SECRET is missing', async () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/print_zilla',
      REDIS_URL: 'redis://127.0.0.1:6379',
      GOOGLE_CLIENT_ID: '12345-test.apps.googleusercontent.com',
    });

    const { app } = await buildApp({
      env,
      prisma: {} as PrismaClient,
      redis: createMockRedis(),
      logger: false,
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/google',
      payload: {
        code: '4/0A_mock_auth_code_123456',
        redirectUri: 'https://print-zilla.vercel.app/account',
      },
    });

    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('GOOGLE_REDIRECT_NOT_CONFIGURED');

    await app.close();
  });
});
