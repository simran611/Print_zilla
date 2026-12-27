import compress from '@fastify/compress';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify, { type FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { getEffectiveAuthSecret, type AppEnv } from './config/env.js';
import { buildLoggerConfig } from './config/logger.js';
import { getPrismaClient } from './db/prisma.js';
import { createRedisClient } from './db/redis.js';
import { createCatalogProviders } from './integrations/makerworld/providerFactory.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { registerAddressRoutes } from './routes/addresses.js';
import { registerAdminAuthRoutes } from './routes/adminAuth.js';
import { registerAdminModuleRoutes } from './routes/adminModules.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCartRoutes } from './routes/cart.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerCustomPrintRoutes } from './routes/customPrint.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerMediaAcquisitionRoutes } from './routes/mediaAcquisition.js';
import { registerNotificationRoutes } from './routes/notifications.js';
import { registerOrderRoutes } from './routes/orders.js';
import { registerOwnerCatalogRoutes } from './routes/ownerCatalog.js';
import { registerStoreEngagementRoutes } from './routes/storeEngagement.js';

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
  const effectiveAuthSecret = getEffectiveAuthSecret(env);

  const app = Fastify({
    trustProxy: true,
    logger: buildLoggerConfig(env, options.logger !== false),
  });

  await app.register(compress, {
    global: true,
    threshold: 1024,
  });
  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  const configuredOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (process.env.VERCEL_URL) {
    configuredOrigins.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    configuredOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  if (process.env.VERCEL) {
    configuredOrigins.push('https://printoraofficial.vercel.app');
    configuredOrigins.push('https://print-zilla.vercel.app');
  }
  const uniqueOrigins = Array.from(new Set(configuredOrigins));

  await app.register(cors, {
    origin: uniqueOrigins,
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

  const vapid = {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT,
  };
  const smsConfig = {
    provider: env.SMS_PROVIDER,
    twilioAccountSid: env.TWILIO_ACCOUNT_SID,
    twilioAuthToken: env.TWILIO_AUTH_TOKEN,
    twilioFromNumber: env.TWILIO_FROM_NUMBER,
    fast2smsApiKey: env.FAST2SMS_API_KEY,
    msg91AuthKey: env.MSG91_AUTH_KEY,
    msg91TemplateId: env.MSG91_TEMPLATE_ID,
  };
  const notificationGateway = {
    vapid,
    sms: smsConfig,
    email: {
      resendApiKey: env.RESEND_API_KEY,
      emailFrom: env.EMAIL_FROM,
      adminAlertWebhookUrl: env.ADMIN_ALERT_WEBHOOK_URL,
    },
    storefrontBaseUrl: configuredOrigins[0] || 'https://printoraofficial.vercel.app',
  };
  const razorpayConfig = {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    fallbackWebhookSecret: env.PAYMENT_WEBHOOK_SECRET,
  };

  await registerAdminAuthRoutes(app, redis, env);

  const mediaProvider = createCatalogProviders(env).find((p) => Boolean(p.downloadMedia));
  await registerCatalogRoutes(app, prisma, { mediaProvider, env, redis });
  await registerMediaAcquisitionRoutes(app, prisma, env);
  await registerOwnerCatalogRoutes(app, prisma, {
    env,
    jwtSecret: effectiveAuthSecret,
    requireAdminAuth: env.REQUIRE_ADMIN_AUTH,
  });
  await registerAuthRoutes(app, prisma, {
    jwtSecret: effectiveAuthSecret,
    nodeEnv: env.NODE_ENV,
    smsProvider: env.SMS_PROVIDER,
    smsConfig,
    vapid,
    googleClientId: env.GOOGLE_CLIENT_ID,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET,
    redis,
  });
  await registerAddressRoutes(app, prisma, effectiveAuthSecret);
  await registerCartRoutes(app, prisma, effectiveAuthSecret);
  await registerOrderRoutes(app, prisma, {
    env,
    redis,
    jwtSecret: effectiveAuthSecret,
    paymentWebhookSecret: env.PAYMENT_WEBHOOK_SECRET,
    requireAdminAuth: env.REQUIRE_ADMIN_AUTH,
    vapid,
    razorpay: razorpayConfig,
    gateway: notificationGateway,
  });
  await registerCustomPrintRoutes(app, prisma, {
    jwtSecret: effectiveAuthSecret,
    vapid,
    redis,
  });
  await registerNotificationRoutes(app, prisma, {
    jwtSecret: effectiveAuthSecret,
    vapid,
  });
  await registerAdminRoutes(app, prisma, env);
  await registerAdminModuleRoutes(app, prisma, redis, env);
  await registerStoreEngagementRoutes(app, prisma, effectiveAuthSecret, env, redis);

  return { app, prisma, redis };
}
