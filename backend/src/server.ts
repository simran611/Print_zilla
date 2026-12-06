import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { ensureCatalogDefaults } from './db/ensureCatalogDefaults.js';
import { checkDatabaseHealth, disconnectPrisma } from './db/prisma.js';
import { checkRedisHealth } from './db/redis.js';
import { bootEmbeddedCatalogSyncWorker } from './workers/catalogSyncWorker.js';

async function main() {
  const env = loadEnv();
  const { app, prisma, redis } = await buildApp({ env });

  const dbCheck = await checkDatabaseHealth(prisma);
  if (!dbCheck.ok) {
    app.log.warn(
      { error: dbCheck.error },
      'PostgreSQL is not reachable at startup; /health/ready will report degraded until DB is available'
    );
  } else {
    app.log.info({ latencyMs: dbCheck.latencyMs }, 'PostgreSQL connection verified');
    await ensureCatalogDefaults(prisma);
  }

  const redisCheck = await checkRedisHealth(redis);
  if (!redisCheck.ok) {
    app.log.warn(
      { error: redisCheck.error },
      'Redis is not reachable at startup; /health/ready will report degraded until Redis is available'
    );
  } else {
    app.log.info({ latencyMs: redisCheck.latencyMs }, 'Redis connection verified');
  }

  let embeddedWorker: { close: () => Promise<void> } | null = null;
  if (env.ENABLE_EMBEDDED_WORKER && dbCheck.ok && redisCheck.ok) {
    embeddedWorker = await bootEmbeddedCatalogSyncWorker({ env, prisma, redis });
  }

  const shutdown = async (signal: string) => {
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
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
