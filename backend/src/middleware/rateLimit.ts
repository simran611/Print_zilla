import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Redis } from 'ioredis';
import { AppError } from './errorHandler.js';

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const MAX_MEMORY_BUCKETS = 10_000;
const memoryBuckets = new Map<string, MemoryBucket>();

export interface RateLimitOptions {
  namespace: string;
  max: number;
  windowMs: number;
  keySuffix?: string;
  message?: string;
}

function pruneExpiredBuckets(now: number): void {
  if (memoryBuckets.size < MAX_MEMORY_BUCKETS) return;
  for (const [k, v] of memoryBuckets.entries()) {
    if (v.resetAt <= now) {
      memoryBuckets.delete(k);
    }
  }
  if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    const firstKey = memoryBuckets.keys().next().value;
    if (firstKey) memoryBuckets.delete(firstKey);
  }
}

export function getClientIp(request: FastifyRequest): string {
  const fwd = request.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.ip || 'unknown';
}

export async function enforceRateLimit(
  request: FastifyRequest,
  reply: FastifyReply,
  redis: Redis | undefined,
  options: RateLimitOptions
): Promise<void> {
  const now = Date.now();
  const clientIp = getClientIp(request);
  const rawKey = options.keySuffix
    ? `rl:${options.namespace}:${clientIp}:${options.keySuffix}`
    : `rl:${options.namespace}:${clientIp}`;

  let count = 0;
  let resetAt = now + options.windowMs;
  let usedRedis = false;

  if (redis && redis.status === 'ready') {
    try {
      const nextCount = await redis.incr(rawKey);
      if (nextCount === 1) {
        await redis.pexpire(rawKey, options.windowMs);
      }
      const pttl = await redis.pttl(rawKey);
      count = nextCount;
      resetAt = now + (pttl > 0 ? pttl : options.windowMs);
      usedRedis = true;
    } catch {
      usedRedis = false;
    }
  }

  if (!usedRedis) {
    pruneExpiredBuckets(now);
    const existing = memoryBuckets.get(rawKey);
    if (!existing || existing.resetAt <= now) {
      const bucket: MemoryBucket = { count: 1, resetAt: now + options.windowMs };
      memoryBuckets.set(rawKey, bucket);
      count = 1;
      resetAt = bucket.resetAt;
    } else {
      existing.count += 1;
      count = existing.count;
      resetAt = existing.resetAt;
    }
  }

  const remaining = Math.max(0, options.max - count);
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));

  reply.header('X-RateLimit-Limit', String(options.max));
  reply.header('X-RateLimit-Remaining', String(remaining));
  reply.header('X-RateLimit-Reset', String(Math.ceil(resetAt / 1000)));

  if (count > options.max) {
    reply.header('Retry-After', String(retryAfterSeconds));
    throw new AppError(
      options.message ?? 'Too many requests. Please wait before trying again.',
      429,
      'RATE_LIMIT_EXCEEDED',
      { retryAfterSeconds }
    );
  }
}

export function clearRateLimitBucketsForTests(): void {
  memoryBuckets.clear();
}
