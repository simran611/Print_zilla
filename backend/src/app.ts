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
import { registerAddressRoutes } from './routes/addresses.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCartRoutes } from './routes/cart.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerCustomPrintRoutes } from './routes/customPrint.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerMediaAcquisitionRoutes } from './routes/mediaAcquisition.js';
import { registerOrderRoutes } from './routes/orders.js';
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
  await registerOwnerCatalogRoutes(app, prisma, {
    jwtSecret: env.AUTH_JWT_SECRET,
    requireAdminAuth: env.REQUIRE_ADMIN_AUTH,
  });
  await registerAuthRoutes(app, prisma, env.AUTH_JWT_SECRET);
  await registerAddressRoutes(app, prisma, env.AUTH_JWT_SECRET);
  await registerCartRoutes(app, prisma, env.AUTH_JWT_SECRET);
  await registerOrderRoutes(app, prisma, {
    jwtSecret: env.AUTH_JWT_SECRET,
    paymentWebhookSecret: env.PAYMENT_WEBHOOK_SECRET,
    requireAdminAuth: env.REQUIRE_ADMIN_AUTH,
  });
  await registerCustomPrintRoutes(app, prisma, env.AUTH_JWT_SECRET);

  return { app, prisma, redis };
}
