import type { Redis } from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { TtlLruCache } from '../src/utils/responseCache.js';

describe('TtlLruCache with Redis L2 backing', () => {
  it('hydrates from Redis L2 on L1 cold-start miss without re-running compute', async () => {
    const store = new Map<string, string>([
      ['pz:catalog:v4:home:v2', JSON.stringify({ categories: [{ id: 'figurines' }] })],
    ]);

    const fakeRedis = {
      status: 'ready',
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, val: string) => {
        store.set(key, val);
        return 'OK';
      }),
      scan: vi.fn(async () => ['0', []] as [string, string[]]),
      del: vi.fn(async () => 0),
    } as unknown as Redis;

    const cache = new TtlLruCache(20);
    cache.attachRedis(fakeRedis);

    const compute = vi.fn(async () => ({ categories: [{ id: 'computed' }] }));
    const first = await cache.getOrCompute('home:v2', 60_000, compute);
    const second = await cache.getOrCompute('home:v2', 60_000, compute);

    expect(first).toEqual({ categories: [{ id: 'figurines' }] });
    expect(second).toEqual({ categories: [{ id: 'figurines' }] });
    expect(compute).not.toHaveBeenCalled();
    expect(fakeRedis.get).toHaveBeenCalledTimes(1);
  });

  it('writes computed payload to L1 and Redis L2 and clears matching keys on invalidation', async () => {
    const store = new Map<string, string>();
    const fakeRedis = {
      status: 'ready',
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, val: string) => {
        store.set(key, val);
        return 'OK';
      }),
      scan: vi.fn(async () => ['0', [...store.keys()]] as [string, string[]]),
      del: vi.fn(async (...keys: string[]) => {
        for (const k of keys) store.delete(k);
        return keys.length;
      }),
    } as unknown as Redis;

    const cache = new TtlLruCache(20);
    cache.attachRedis(fakeRedis);

    const result = await cache.getOrCompute('categories:all', 60_000, async () => ({ count: 13 }));
    expect(result).toEqual({ count: 13 });
    await vi.waitFor(() => {
      expect(store.has('pz:catalog:v4:categories:all')).toBe(true);
    });

    cache.clear();
    await vi.waitFor(() => {
      expect(store.size).toBe(0);
    });
  });

  it('falls back to compute gracefully when Redis is unavailable or errors', async () => {
    const fakeRedis = {
      status: 'ready',
      get: vi.fn(async () => {
        throw new Error('Redis unavailable');
      }),
      set: vi.fn(async () => 'OK'),
      scan: vi.fn(async () => ['0', []] as [string, string[]]),
      del: vi.fn(async () => 0),
    } as unknown as Redis;

    const cache = new TtlLruCache(20);
    cache.attachRedis(fakeRedis);

    const compute = vi.fn(async () => ({ ok: true }));
    const res = await cache.getOrCompute('home:v2', 60_000, compute);

    expect(res).toEqual({ ok: true });
    expect(compute).toHaveBeenCalledTimes(1);
  });
});
