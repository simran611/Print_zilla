import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

describe('Environment Configuration Validation', () => {
  it('parses valid development environment with defaults', () => {
    const env = parseEnv({
      DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.MAKERWORLD_PROVIDER).toBe('fetchlayer');
    expect(env.REDIS_URL).toBe('redis://127.0.0.1:6379');
  });

  it('rejects missing DATABASE_URL', () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/i);
  });

  it('rejects unsupported MAKERWORLD_PROVIDER', () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: 'postgresql://postgres:secret@localhost:5432/print_zilla',
        MAKERWORLD_PROVIDER: 'scraper',
      })
    ).toThrow(/MAKERWORLD_PROVIDER/i);
  });
});
