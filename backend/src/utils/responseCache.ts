/**
 * Lightweight in-memory TTL/LRU response cache with single-flight request
 * coalescing and optional Redis L2 backing so cold restarts recover cached
 * catalog payloads in milliseconds instead of repeating heavy database queries.
 */

import type { Redis } from 'ioredis';

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

const REDIS_CACHE_PREFIX = 'pz:catalog:v3:';
const REDIS_READ_TIMEOUT_MS = 300;

async function readRedisWithTimeout(redis: Redis, key: string): Promise<string | null> {
  if (redis.status !== 'ready') return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      redis.get(key),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), REDIS_READ_TIMEOUT_MS);
      }),
    ]);
    return result;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class TtlLruCache<V = unknown> {
  private readonly store = new Map<string, CacheEntry<V>>();
  private readonly inFlight = new Map<string, Promise<V>>();
  private redis: Redis | null = null;

  constructor(private readonly maxEntries = 250) {}

  public attachRedis(redis: Redis | undefined): void {
    this.redis = redis ?? null;
  }

  public get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  public set(key: string, value: V, ttlMs: number): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  public async getOrCompute<T extends V>(
    key: string,
    ttlMs: number,
    compute: () => Promise<T>,
    shouldCache?: (value: T) => boolean,
    redisTtlSeconds?: number
  ): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return cached as T;
    }

    const existing = this.inFlight.get(key);
    if (existing) {
      return (await existing) as T;
    }

    const promise = (async () => {
      if (this.redis) {
        const raw = await readRedisWithTimeout(this.redis, `${REDIS_CACHE_PREFIX}${key}`);
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as T;
            this.set(key, parsed, ttlMs);
            return parsed;
          } catch {
            // ignore corrupted cache entries
          }
        }
      }

      const result = await compute();
      if (!shouldCache || shouldCache(result)) {
        this.set(key, result, ttlMs);
        if (this.redis && this.redis.status === 'ready') {
          const ttlSec = redisTtlSeconds ?? Math.max(60, Math.ceil((ttlMs * 3) / 1000));
          void this.redis
            .set(`${REDIS_CACHE_PREFIX}${key}`, JSON.stringify(result), 'EX', ttlSec)
            .catch(() => {});
        }
      }
      return result;
    })().finally(() => {
      this.inFlight.delete(key);
    });

    this.inFlight.set(key, promise);
    return promise;
  }

  public clear(): void {
    this.store.clear();
    if (this.redis && this.redis.status === 'ready') {
      const redis = this.redis;
      void (async () => {
        try {
          let cursor = '0';
          do {
            const [nextCursor, keys] = await redis.scan(
              cursor,
              'MATCH',
              `${REDIS_CACHE_PREFIX}*`,
              'COUNT',
              100
            );
            cursor = nextCursor;
            if (keys.length > 0) {
              await redis.del(...keys);
            }
          } while (cursor !== '0');
        } catch {
          // non-fatal Redis cleanup error
        }
      })();
    }
  }
}

export interface CachedMediaEntry {
  bytes: Buffer;
  mime: string;
  etag: string;
}

export class MediaByteCache {
  private readonly store = new Map<string, CachedMediaEntry>();
  private totalBytes = 0;

  constructor(
    private readonly maxBytes = 48 * 1024 * 1024,
    private readonly maxEntries = 320,
    private readonly maxItemBytes = 2 * 1024 * 1024
  ) {}

  public get(key: string): CachedMediaEntry | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    this.store.delete(key);
    this.store.set(key, entry);
    return entry;
  }

  public set(key: string, entry: CachedMediaEntry): void {
    if (entry.bytes.byteLength > this.maxItemBytes) {
      return;
    }

    const existing = this.store.get(key);
    if (existing) {
      this.totalBytes -= existing.bytes.byteLength;
      this.store.delete(key);
    }

    while (
      (this.store.size >= this.maxEntries ||
        this.totalBytes + entry.bytes.byteLength > this.maxBytes) &&
      this.store.size > 0
    ) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      const removed = this.store.get(oldestKey);
      this.store.delete(oldestKey);
      if (removed) {
        this.totalBytes -= removed.bytes.byteLength;
      }
    }

    this.store.set(key, entry);
    this.totalBytes += entry.bytes.byteLength;
  }
}

const activeCatalogCaches = new Set<TtlLruCache<unknown>>();

export function registerCatalogCache(cache: TtlLruCache<unknown>): void {
  activeCatalogCaches.add(cache);
}

export function invalidateAllCatalogCaches(): void {
  for (const cache of activeCatalogCaches) {
    cache.clear();
  }
}
