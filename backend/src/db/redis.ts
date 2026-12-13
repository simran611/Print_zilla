import { Redis } from 'ioredis';

export function createRedisClient(redisUrl: string): Redis {
  const usesTls = redisUrl.startsWith('rediss://');
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    lazyConnect: true,
    enableOfflineQueue: false,
    ...(usesTls ? { tls: {} } : {}),
  });
  // Prevent unhandled ioredis socket errors from crashing the API server when Redis is offline
  client.on('error', () => {});
  return client;
}

export async function checkRedisHealth(redis: Redis): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const started = Date.now();
  try {
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const pong = await redis.ping();
    return {
      ok: pong === 'PONG',
      latencyMs: Date.now() - started,
      ...(pong === 'PONG' ? {} : { error: `Unexpected PING response: ${pong}` }),
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Unknown Redis error',
    };
  }
}
