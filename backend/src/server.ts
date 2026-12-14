import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { ensureCatalogDefaults } from './db/ensureCatalogDefaults.js';
import { checkDatabaseHealth, disconnectPrisma } from './db/prisma.js';
import { checkRedisHealth } from './db/redis.js';
import { bootEmbeddedCatalogSyncWorker } from './workers/catalogSyncWorker.js';

async function main() {
  const env = loadEnv();
  const { app, prisma, redis } = await buildApp({ env });

  let embeddedWorker: { close: () => Promise<void> } | null = null;
  let shuttingDown = false;

  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Shutting down Print Zilla backend...');
    if (embeddedWorker) {
      await embeddedWorker.close();
    }
    await app.close();
    await disconnectPrisma();
    redis.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });

  // Run DB/Redis checks, catalog default check, and background worker init without blocking HTTP bind
  void (async () => {
    const [dbCheck, redisCheck] = await Promise.all([
      checkDatabaseHealth(prisma),
      checkRedisHealth(redis),
    ]);

    if (!dbCheck.ok) {
      app.log.warn(
        { error: dbCheck.error },
        'PostgreSQL is not reachable at startup; /health/ready will report degraded until DB is available'
      );
    } else {
      app.log.info({ latencyMs: dbCheck.latencyMs }, 'PostgreSQL connection verified');
      await ensureCatalogDefaults(prisma);
    }

    if (!redisCheck.configured) {
      app.log.info('Redis is not configured; using in-memory response caching');
    } else if (!redisCheck.ok) {
      app.log.warn(
        { error: redisCheck.error },
        'Redis is not reachable at startup; /health/ready will report degraded until Redis is available'
      );
    } else {
      app.log.info({ latencyMs: redisCheck.latencyMs }, 'Redis connection verified');
    }

    if (dbCheck.ok) {
      // Pre-warm home and category caches sequentially so startup avoids duplicate category queries
      await app.inject({ method: 'GET', url: '/api/v1/home' }).catch(() => null);
      await app.inject({ method: 'GET', url: '/api/v1/categories' }).catch(() => null);
    }

    if (!shuttingDown && env.ENABLE_EMBEDDED_WORKER && dbCheck.ok && redisCheck.configured && redisCheck.ok) {
      embeddedWorker = await bootEmbeddedCatalogSyncWorker({ env, prisma, redis });
    }
  })();
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
