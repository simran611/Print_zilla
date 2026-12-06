import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../middleware/errorHandler.js';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN';
  iat: number;
  exp: number;
}

const DEFAULT_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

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
  ttlSeconds = DEFAULT_TOKEN_TTL_SECONDS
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
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  return verifyJwtToken(token, jwtSecret);
}

export function requireAdminUser(
  request: FastifyRequest,
  jwtSecret: string
): AuthTokenPayload {
  const user = requireAuthUser(request, jwtSecret);
  if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
    throw new AppError('Admin access required', 403, 'FORBIDDEN');
  }
  return user;
}
