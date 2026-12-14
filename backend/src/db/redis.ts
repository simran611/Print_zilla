import { Redis } from 'ioredis';

const unconfiguredRedisClients = new WeakSet<Redis>();

export function isRedisUrlConfigured(redisUrl?: string): boolean {
  const trimmed = (redisUrl ?? '').trim();
  if (!trimmed || trimmed === 'disabled' || trimmed === 'none') {
    return false;
  }
  if (process.env.VERCEL && /^rediss?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(trimmed)) {
    return false;
  }
  return true;
}

export function createRedisClient(redisUrl: string): Redis {
  const configured = isRedisUrlConfigured(redisUrl);
  const effectiveUrl = configured ? redisUrl.trim() : 'redis://127.0.0.1:6379';
  const usesTls = effectiveUrl.startsWith('rediss://');
  const client = new Redis(effectiveUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    lazyConnect: true,
    enableOfflineQueue: false,
    ...(usesTls ? { tls: {} } : {}),
  });
  if (!configured) {
    unconfiguredRedisClients.add(client);
  }
  // Prevent unhandled ioredis socket errors from crashing the API server when Redis is offline
  client.on('error', () => {});
  return client;
}

export async function checkRedisHealth(redis: Redis): Promise<{
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  error?: string;
}> {
  if (unconfiguredRedisClients.has(redis)) {
    return {
      ok: true,
      configured: false,
      latencyMs: 0,
    };
  }
  const started = Date.now();
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const pong = await redis.ping();
    return {
      ok: pong === 'PONG',
      configured: true,
      latencyMs: Date.now() - started,
      ...(pong === 'PONG' ? {} : { error: `Unexpected PING response: ${pong}` }),
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Unknown Redis error',
    };
  }
}
