import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify, { type FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import type { AppEnv } from './config/env.js';
import { buildLoggerConfig } from './config/logger.js';
import { getPrismaClient } from './db/prisma.js';
import { createRedisClient } from './db/redis.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerMediaAcquisitionRoutes } from './routes/mediaAcquisition.js';
import { registerOwnerCatalogRoutes } from './routes/ownerCatalog.js';

export interface BuildAppOptions {
  env: AppEnv;
  prisma?: PrismaClient;
  redis?: Redis;
  logger?: boolean;
}

export async function buildApp(options: BuildAppOptions): Promise<{
  app: FastifyInstance;
  prisma: PrismaClient;
  redis: Redis;
}> {
  const { env } = options;
  const prisma = options.prisma ?? getPrismaClient(env.DATABASE_URL);
  const redis = options.redis ?? createRedisClient(env.REDIS_URL);

  const app = Fastify({
    logger: buildLoggerConfig(env, options.logger !== false),
  });

  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  });

  app.setErrorHandler(globalErrorHandler);

  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Route ${request.method} ${request.url} not found`,
      },
    });
  });

  await registerHealthRoutes(app, {
    prisma,
    redis,
    environment: env.NODE_ENV,
  });

  await registerCatalogRoutes(app, prisma);
  await registerMediaAcquisitionRoutes(app, prisma);
  await registerOwnerCatalogRoutes(app, prisma);

  return { app, prisma, redis };
}
