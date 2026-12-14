import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { checkDatabaseHealth } from '../db/prisma.js';
import { checkRedisHealth } from '../db/redis.js';

export interface HealthRouteDeps {
  prisma: PrismaClient;
  redis: Redis;
  environment: string;
}

export async function registerHealthRoutes(
  app: FastifyInstance,
  deps: HealthRouteDeps
) {
  // Fast liveness probe (does not hit external dependencies)
  app.get('/health', async () => {
    return {
      status: 'ok',
      service: 'print-zilla-backend',
      environment: deps.environment,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  });

  // Readiness probe (verifies PostgreSQL + Redis connectivity)
  app.get('/health/ready', async (_request, reply) => {
    const [database, redis] = await Promise.all([
      checkDatabaseHealth(deps.prisma),
      checkRedisHealth(deps.redis),
    ]);

    const ready = database.ok && (!redis.configured || redis.ok);
    const statusCode = ready ? 200 : 503;

    return reply.status(statusCode).send({
      status: ready ? 'ready' : 'degraded',
      service: 'print-zilla-backend',
      checks: {
        postgres: database,
        redis,
      },
      timestamp: new Date().toISOString(),
    });
  });
}
