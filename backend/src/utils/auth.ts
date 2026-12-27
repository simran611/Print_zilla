import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { FastifyRequest } from 'fastify';
import {
  type AppEnv,
  getEffectiveAuthSecret,
  isInsecureDevSecret,
  isProductionRuntime,
  shouldEnforceAdminAuth,
} from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const ADMIN_SESSION_COOKIE_NAME = 'printora_admin_session';
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export interface AuthTokenPayload {
  userId: string;
  sessionId?: string;
  email: string;
  role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  iat: number;
  exp: number;
}

export const SIX_MONTHS_SECONDS = 180 * 24 * 60 * 60; // 180 days (~6 months)
export const SIX_MONTHS_MS = SIX_MONTHS_SECONDS * 1000;

export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+') && digits.length >= 8) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }
  return trimmed;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function hashSha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function timingSafeHashEquals(rawValue: string, expectedHexHash: string): boolean {
  const actual = Buffer.from(hashSha256(rawValue), 'hex');
  const expected = Buffer.from(expectedHexHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signJwtToken(
  payload: Omit<AuthTokenPayload, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds = SIX_MONTHS_SECONDS
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: AuthTokenPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${signature}`;
}

export function verifyJwtToken(token: string, secret: string): AuthTokenPayload {
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new AppError('Invalid authorization token format', 401, 'UNAUTHORIZED');
  }
  const [header, body, sig] = segments;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new AppError('Invalid or tampered authorization token', 401, 'UNAUTHORIZED');
  }

  let parsed: AuthTokenPayload;
  try {
    parsed = JSON.parse(base64UrlDecode(body)) as AuthTokenPayload;
  } catch {
    throw new AppError('Malformed authorization token payload', 401, 'UNAUTHORIZED');
  }

  const now = Math.floor(Date.now() / 1000);
  if (!parsed.userId || !parsed.exp || parsed.exp < now) {
    throw new AppError('Session token has expired; please sign in again', 401, 'TOKEN_EXPIRED');
  }

  return parsed;
}

export function extractBearerToken(request: FastifyRequest): string | null {
  const raw = request.headers.authorization;
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function getOptionalAuthUser(
  request: FastifyRequest,
  jwtSecret: string
): AuthTokenPayload | null {
  const token = extractBearerToken(request);
  if (!token) return null;
  try {
    return verifyJwtToken(token, jwtSecret);
  } catch {
    return null;
  }
}

export function requireAuthUser(
  request: FastifyRequest,
  jwtSecret: string
): AuthTokenPayload {
  const token = extractBearerToken(request);
  if (!token) {
    throw new AppError('Please log in to continue', 401, 'UNAUTHORIZED');
  }
  return verifyJwtToken(token, jwtSecret);
}

export async function requireActiveSession(
  request: FastifyRequest,
  prisma: PrismaClient,
  jwtSecret: string
): Promise<AuthTokenPayload> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new AppError('Please log in to continue', 401, 'UNAUTHORIZED');
  }
  const payload = verifyJwtToken(token, jwtSecret);
  const now = new Date();
  const ACTIVITY_UPDATE_INTERVAL_MS = 60 * 60 * 1000;

  if (payload.sessionId) {
    const session = await prisma.userSession.findUnique({
      where: { id: payload.sessionId },
      include: { user: true },
    });
    const user = session?.user;
    if (!user || user.deletedAt) {
      throw new AppError('Account not found or deleted', 401, 'UNAUTHORIZED');
    }
    if (user.permanentlyBanned) {
      throw new AppError(
        'This account has been permanently blocked due to repeated tampering.',
        403,
        'ACCOUNT_PERMANENTLY_BANNED'
      );
    }
    if (user.blockedUntil && user.blockedUntil > now) {
      throw new AppError(
        `Account is temporarily blocked until ${user.blockedUntil.toISOString()} due to suspicious modification attempt.`,
        403,
        'ACCOUNT_TEMPORARILY_BLOCKED',
        { blockedUntil: user.blockedUntil.toISOString() }
      );
    }
    if (!user.isActive) {
      throw new AppError('Account is deactivated', 403, 'ACCOUNT_INACTIVE');
    }
    if (!session || session.revokedAt !== null || session.userId !== user.id) {
      throw new AppError('Device session has been logged out; please log in again.', 401, 'SESSION_REVOKED');
    }
    const inactivityLimit = new Date(now.getTime() - SIX_MONTHS_MS);
    if (session.lastActiveAt < inactivityLimit || session.expiresAt < now) {
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      throw new AppError(
        'Session expired after 6 months of inactivity; please log in again.',
        401,
        'SESSION_INACTIVE_EXPIRED'
      );
    }
    if (now.getTime() - session.lastActiveAt.getTime() > ACTIVITY_UPDATE_INTERVAL_MS) {
      await Promise.all([
        prisma.userSession.update({
          where: { id: session.id },
          data: {
            lastActiveAt: now,
            expiresAt: new Date(now.getTime() + SIX_MONTHS_MS),
          },
        }),
        prisma.user.update({
          where: { id: user.id },
          data: { lastActiveAt: now },
        }),
      ]);
    }
    return payload;
  }

  const user = await prisma.user.findFirst({
    where: { id: payload.userId, deletedAt: null },
  });
  if (!user) {
    throw new AppError('Account not found or deleted', 401, 'UNAUTHORIZED');
  }

  if (user.permanentlyBanned) {
    throw new AppError(
      'This account has been permanently blocked due to repeated tampering.',
      403,
      'ACCOUNT_PERMANENTLY_BANNED'
    );
  }
  if (user.blockedUntil && user.blockedUntil > now) {
    throw new AppError(
      `Account is temporarily blocked until ${user.blockedUntil.toISOString()} due to suspicious modification attempt.`,
      403,
      'ACCOUNT_TEMPORARILY_BLOCKED',
      { blockedUntil: user.blockedUntil.toISOString() }
    );
  }
  if (!user.isActive) {
    throw new AppError('Account is deactivated', 403, 'ACCOUNT_INACTIVE');
  }

  if (
    user.lastActiveAt instanceof Date &&
    now.getTime() - user.lastActiveAt.getTime() > ACTIVITY_UPDATE_INTERVAL_MS
  ) {
    await prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: now },
    });
  }

  return payload;
}

export async function issueDeviceSession(params: {
  prisma: PrismaClient;
  user: { id: string; email: string | null; role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN' };
  jwtSecret: string;
  deviceId?: string;
  deviceName?: string;
}): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const { prisma, user, jwtSecret } = params;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SIX_MONTHS_MS);
  const deviceId = (params.deviceId?.trim() || crypto.randomUUID()).slice(0, 128);
  const sessionId = crypto.randomUUID();

  const token = signJwtToken(
    {
      userId: user.id,
      sessionId,
      email: user.email ?? '',
      role: user.role,
    },
    jwtSecret,
    SIX_MONTHS_SECONDS
  );

  await prisma.userSession.create({
    data: {
      id: sessionId,
      userId: user.id,
      deviceId,
      deviceName: params.deviceName?.slice(0, 160) ?? 'Web Browser',
      tokenHash: hashSha256(token),
      lastActiveAt: now,
      expiresAt,
    },
  });

  return { token, sessionId, expiresAt };
}

export function parseCookies(request: FastifyRequest): Record<string, string> {
  const header = request.headers.cookie;
  if (!header || typeof header !== 'string') return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function shouldUseSecureCookies(request: FastifyRequest, nodeEnv?: string): boolean {
  if (nodeEnv === 'production' || Boolean(process.env.VERCEL)) return true;
  const proto = request.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return request.protocol === 'https';
}

export function buildAdminSessionSetCookieHeader(
  token: string,
  maxAgeSeconds: number,
  secure: boolean
): string {
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function signAdminCookieToken(
  email: string,
  secret: string,
  ttlSeconds = ADMIN_SESSION_TTL_SECONDS
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: 'admin',
      email: email.trim().toLowerCase(),
      role: 'SUPER_ADMIN',
      iat: now,
      exp: now + ttlSeconds,
    })
  );
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(payload).digest());
  return `${payload}.${sig}`;
}

export function verifyAdminCookieToken(token: string, secret: string): AuthTokenPayload {
  const segments = token.split('.');
  if (segments.length !== 2 || !segments[0] || !segments[1]) {
    throw new AppError('Invalid admin session cookie', 401, 'UNAUTHORIZED');
  }
  const [payloadPart, sigPart] = segments;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(payloadPart).digest()
  );
  const sigBuf = Buffer.from(sigPart);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new AppError('Invalid or tampered admin session', 401, 'UNAUTHORIZED');
  }

  let parsed: { sub?: string; email?: string; role?: string; iat?: number; exp?: number };
  try {
    parsed = JSON.parse(base64UrlDecode(payloadPart)) as {
      sub?: string;
      email?: string;
      role?: string;
      iat?: number;
      exp?: number;
    };
  } catch {
    throw new AppError('Malformed admin session', 401, 'UNAUTHORIZED');
  }

  const now = Math.floor(Date.now() / 1000);
  if (
    parsed.sub !== 'admin' ||
    !parsed.email ||
    (parsed.role !== 'ADMIN' && parsed.role !== 'SUPER_ADMIN') ||
    !parsed.exp ||
    parsed.exp < now
  ) {
    throw new AppError('Admin session expired; please sign in again', 401, 'TOKEN_EXPIRED');
  }

  return {
    userId: 'studio-admin',
    sessionId: 'admin-cookie',
    email: parsed.email,
    role: parsed.role,
    iat: parsed.iat ?? now,
    exp: parsed.exp,
  };
}

export function isAdminAuthConfigured(
  env: Pick<AppEnv, 'ADMIN_EMAIL' | 'ADMIN_PASSWORD' | 'ADMIN_PASSWORD_HASH'>
): boolean {
  const hasEmail = Boolean(env.ADMIN_EMAIL?.trim());
  const hasPass = Boolean(env.ADMIN_PASSWORD?.trim() || env.ADMIN_PASSWORD_HASH?.trim());
  return hasEmail && hasPass;
}

export function verifyAdminCredentials(params: {
  email: string;
  password: string;
  adminEmail: string;
  adminPassword?: string;
  adminPasswordHash?: string;
}): boolean {
  const expectedEmail = params.adminEmail.trim().toLowerCase();
  const actualEmail = params.email.trim().toLowerCase();
  if (!expectedEmail || (!params.adminPassword?.trim() && !params.adminPasswordHash?.trim())) {
    return false;
  }

  const emailMatches = timingSafeHashEquals(actualEmail, hashSha256(expectedEmail));

  let passwordMatches = false;
  if (params.adminPasswordHash?.trim()) {
    passwordMatches = verifyPassword(params.password, params.adminPasswordHash.trim());
  } else if (params.adminPassword?.trim()) {
    passwordMatches = timingSafeHashEquals(params.password, hashSha256(params.adminPassword));
  }

  return emailMatches && passwordMatches;
}

export function requireAdminUser(
  request: FastifyRequest,
  jwtSecret: string
): AuthTokenPayload {
  const cookies = parseCookies(request);
  const adminCookie = cookies[ADMIN_SESSION_COOKIE_NAME];
  if (adminCookie) {
    return verifyAdminCookieToken(adminCookie, jwtSecret);
  }

  const user = requireAuthUser(request, jwtSecret);
  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    throw new AppError('Admin access required', 403, 'FORBIDDEN');
  }
  return user;
}

export function enforceAdminAccess(
  request: FastifyRequest,
  env: Pick<AppEnv, 'NODE_ENV' | 'REQUIRE_ADMIN_AUTH' | 'AUTH_SECRET' | 'AUTH_JWT_SECRET'>
): AuthTokenPayload | null {
  if (!shouldEnforceAdminAuth(env)) {
    return null;
  }
  const secret = getEffectiveAuthSecret(env);
  if (isProductionRuntime(env) && isInsecureDevSecret(secret)) {
    throw new AppError(
      'Admin authentication secret is not safely configured.',
      503,
      'ADMIN_AUTH_NOT_CONFIGURED'
    );
  }
  return requireAdminUser(request, secret);
}
