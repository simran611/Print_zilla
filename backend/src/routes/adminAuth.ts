import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import {
  type AppEnv,
  getEffectiveAuthSecret,
  isInsecureDevSecret,
  isProductionRuntime,
} from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { enforceRateLimit } from '../middleware/rateLimit.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  buildAdminSessionSetCookieHeader,
  isAdminAuthConfigured,
  requireAdminUser,
  shouldUseSecureCookies,
  signAdminCookieToken,
  verifyAdminCredentials,
} from '../utils/auth.js';

const adminLoginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(256),
});

export async function registerAdminAuthRoutes(
  app: FastifyInstance,
  redis: Redis,
  env: AppEnv
) {
  const handleLogin = async (
    request: Parameters<typeof shouldUseSecureCookies>[0],
    reply: {
      header: (name: string, val: string) => unknown;
      send: (body: unknown) => unknown;
    }
  ) => {
    const body = adminLoginSchema.parse(request.body);
    await enforceRateLimit(request, reply as never, redis, {
      namespace: 'admin_login',
      max: 8,
      windowMs: 15 * 60 * 1000,
      message: 'Too many admin login attempts. Please wait 15 minutes before trying again.',
    });

    const authSecret = getEffectiveAuthSecret(env);
    const configured = isAdminAuthConfigured(env);
    const weakProdSecret = isProductionRuntime(env) && isInsecureDevSecret(authSecret);

    if (!configured || weakProdSecret) {
      throw new AppError(
        'Server-side admin authentication is not configured. Configure ADMIN_EMAIL, ADMIN_PASSWORD, and a strong AUTH_SECRET.',
        503,
        'ADMIN_AUTH_NOT_CONFIGURED'
      );
    }

    const ok = verifyAdminCredentials({
      email: body.email,
      password: body.password,
      adminEmail: env.ADMIN_EMAIL,
      adminPassword: env.ADMIN_PASSWORD,
      adminPasswordHash: env.ADMIN_PASSWORD_HASH,
    });

    if (!ok) {
      throw new AppError('Invalid administrator credentials.', 401, 'INVALID_ADMIN_CREDENTIALS');
    }

    const token = signAdminCookieToken(env.ADMIN_EMAIL.trim().toLowerCase(), authSecret);
    const secure = shouldUseSecureCookies(request, env.NODE_ENV);
    reply.header(
      'Set-Cookie',
      buildAdminSessionSetCookieHeader(token, ADMIN_SESSION_TTL_SECONDS, secure)
    );
    reply.header('Cache-Control', 'no-store');

    return {
      authenticated: true,
      admin: {
        email: env.ADMIN_EMAIL.trim().toLowerCase(),
        role: 'SUPER_ADMIN' as const,
      },
      expiresAt: new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000).toISOString(),
    };
  };

  const handleSessionCheck = async (
    request: Parameters<typeof requireAdminUser>[0],
    reply: { header: (name: string, val: string) => unknown }
  ) => {
    reply.header('Cache-Control', 'no-store');
    const authSecret = getEffectiveAuthSecret(env);
    if (isProductionRuntime(env) && isInsecureDevSecret(authSecret)) {
      throw new AppError(
        'Server authentication secret is not safely configured.',
        503,
        'ADMIN_AUTH_NOT_CONFIGURED'
      );
    }
    const admin = requireAdminUser(request, authSecret);
    return {
      authenticated: true,
      admin: {
        email: admin.email,
        role: admin.role,
      },
    };
  };

  const handleLogout = async (
    request: Parameters<typeof shouldUseSecureCookies>[0],
    reply: { header: (name: string, val: string) => unknown }
  ) => {
    const secure = shouldUseSecureCookies(request, env.NODE_ENV);
    reply.header('Set-Cookie', buildAdminSessionSetCookieHeader('', 0, secure));
    reply.header('Cache-Control', 'no-store');
    return { authenticated: false, loggedOut: true, cookie: ADMIN_SESSION_COOKIE_NAME };
  };

  app.post('/api/admin/auth', async (request, reply) => handleLogin(request, reply));
  app.post('/api/v1/admin/auth/login', async (request, reply) => handleLogin(request, reply));

  app.get('/api/admin/auth', async (request, reply) => handleSessionCheck(request, reply));
  app.get('/api/v1/admin/auth/session', async (request, reply) =>
    handleSessionCheck(request, reply)
  );

  app.delete('/api/admin/auth', async (request, reply) => handleLogout(request, reply));
  app.post('/api/v1/admin/auth/logout', async (request, reply) => handleLogout(request, reply));
}
