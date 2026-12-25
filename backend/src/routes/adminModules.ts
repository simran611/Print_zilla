import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import { checkFirestoreHealth, isFirestoreEnabledForEnv } from '../db/firestore.js';
import { checkDatabaseHealth } from '../db/prisma.js';
import { checkRedisHealth } from '../db/redis.js';
import { recoverMissingProductImage } from '../services/imageCacheService.js';
import {
  appendFirestoreChatMessage,
  createFirestoreChatThread,
  getFirestoreChatById,
  listAllActiveFirestoreReviews,
  listAllAdminChats,
  updateFirestoreChatThread,
} from '../services/firestoreStore.js';
import {
  collectInfrastructureTelemetry,
  shouldSendCriticalAlert,
} from '../services/infrastructureHealthService.js';
import {
  deleteFirestoreOverflowLead,
  listFirestoreOverflowAnalyticsEventsSince,
  listFirestoreOverflowLeads,
  runNeonToFirestoreOffload,
  updateFirestoreOverflowLead,
} from '../services/storageOverflowService.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  isAdminWebhookConfigured,
  isEmailGatewayConfigured,
} from '../services/notificationGateway.js';
import {
  buildNotificationGatewayFromEnv,
  dispatchUserNotification,
  notifyStudioAdmins,
} from '../services/notificationService.js';
import { getRazorpayMode, isRazorpayConfigured } from '../services/razorpayService.js';
import { isSmsGatewayConfigured } from '../services/smsService.js';
import { requireAdminUser } from '../utils/auth.js';
import { invalidateAllCatalogCaches } from '../utils/responseCache.js';

export const DEFAULT_STORE_SETTINGS = {
  id: 'default',
  storeName: 'Printora',
  supportEmail: 'printora.lim@gmail.com',
  supportPhone: '+91 22 4890 1122',
  announcementEnabled: true,
  announcementText:
    'Free insured express shipping on orders above ₹999 • Bambu Lab MakerWorld Catalog Live',
  dispatchPromiseText: 'Ready-to-ship within 24 hours',
  pricePerGramPaise: 500,
  freeShippingThresholdPaise: 99900,
  standardDeliveryFeePaise: 7900,
  customQuoteBasePaise: 14900,
  codEnabled: true,
  upiEnabled: true,
  cardEnabled: true,
  autoSyncEnabled: true,
  makerworldOnlyMode: true,
  defaultSyncLimit: 24,
  maintenanceMode: false,
  orderAlertEmail: 'printora.lim@gmail.com',
  lowRatingAlertThreshold: 3,
} as const;

export function serializeStoreSettings(row: {
  id: string;
  storeName: string;
  supportEmail: string;
  supportPhone: string;
  announcementEnabled: boolean;
  announcementText: string;
  dispatchPromiseText: string;
  pricePerGramPaise: number;
  freeShippingThresholdPaise: number;
  standardDeliveryFeePaise: number;
  customQuoteBasePaise: number;
  codEnabled: boolean;
  upiEnabled: boolean;
  cardEnabled: boolean;
  autoSyncEnabled: boolean;
  makerworldOnlyMode: boolean;
  defaultSyncLimit: number;
  maintenanceMode: boolean;
  orderAlertEmail: string;
  lowRatingAlertThreshold: number;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    storeName: row.storeName,
    supportEmail: row.supportEmail,
    supportPhone: row.supportPhone,
    announcementEnabled: row.announcementEnabled,
    announcementText: row.announcementText,
    dispatchPromiseText: row.dispatchPromiseText,
    pricePerGramInr: Number((row.pricePerGramPaise / 100).toFixed(2)),
    freeShippingThresholdInr: Math.round(row.freeShippingThresholdPaise / 100),
    standardDeliveryFeeInr: Math.round(row.standardDeliveryFeePaise / 100),
    customQuoteBaseInr: Math.round(row.customQuoteBasePaise / 100),
    codEnabled: row.codEnabled,
    upiEnabled: row.upiEnabled,
    cardEnabled: row.cardEnabled,
    autoSyncEnabled: row.autoSyncEnabled,
    makerworldOnlyMode: row.makerworldOnlyMode,
    defaultSyncLimit: row.defaultSyncLimit,
    maintenanceMode: row.maintenanceMode,
    orderAlertEmail: row.orderAlertEmail,
    lowRatingAlertThreshold: row.lowRatingAlertThreshold,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getOrCreateStoreSettings(prisma: PrismaClient) {
  const existing = await prisma.storeSetting.findUnique({ where: { id: 'default' } });
  if (existing) {
    const needsLegacySupportMigrate =
      existing.supportEmail === 'concierge@printzilla.in' ||
      existing.supportEmail === 'concierge@printora.in';
    const needsLegacyAlertMigrate =
      existing.orderAlertEmail === 'ops@printzilla.in' ||
      existing.orderAlertEmail === 'ops@printora.in';
    if (existing.storeName === 'Print Zilla' || needsLegacySupportMigrate || needsLegacyAlertMigrate) {
      const migratedData = {
        ...(existing.storeName === 'Print Zilla' ? { storeName: 'Printora' } : {}),
        ...(needsLegacySupportMigrate ? { supportEmail: 'printora.lim@gmail.com' } : {}),
        ...(needsLegacyAlertMigrate ? { orderAlertEmail: 'printora.lim@gmail.com' } : {}),
      };
      try {
        if (typeof prisma.storeSetting.update === 'function') {
          return await prisma.storeSetting.update({
            where: { id: 'default' },
            data: migratedData,
          });
        }
      } catch {
        return { ...existing, ...migratedData };
      }
      return { ...existing, ...migratedData };
    }
    return existing;
  }
  return prisma.storeSetting.create({ data: { ...DEFAULT_STORE_SETTINGS } });
}

function formatDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDayLabel(d: Date): string {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export async function registerAdminModuleRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  redis: Redis,
  env: AppEnv
) {
  const ensureAdminAccess = (request: Parameters<typeof requireAdminUser>[0]) => {
    if (env.REQUIRE_ADMIN_AUTH) {
      requireAdminUser(request, env.AUTH_JWT_SECRET);
    }
  };

  // -------------------------------------------------------------------------
  // 1. SYSTEM HEALTH
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/system-health', async (request) => {
    ensureAdminAccess(request);
    const { refresh } = z
      .object({ refresh: z.enum(['0', '1', 'true', 'false']).optional() })
      .parse(request.query ?? {});
    const forceRefresh = refresh === '1' || refresh === 'true';
    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const useFirestore = isFirestoreEnabledForEnv(env);
    const [
      database,
      redisHealth,
      firestoreHealth,
      publishedProducts,
      archivedProducts,
      unavailableProducts,
      cachedImages,
      pendingImages,
      failedImages,
      customQuotes,
      reviewsCount,
      recentSyncLogs,
      failedSync24h,
      activeSessions,
      violations24h,
      bannedUsers,
      openChats,
    ] = await Promise.all([
      checkDatabaseHealth(prisma),
      checkRedisHealth(redis),
      useFirestore
        ? checkFirestoreHealth()
        : Promise.resolve({ ok: false, configured: false, latencyMs: 0 } as Awaited<
            ReturnType<typeof checkFirestoreHealth>
          >),
      prisma.product.count({ where: { publishStatus: 'PUBLISHED', deletedAt: null } }),
      prisma.product.count({ where: { publishStatus: 'ARCHIVED' } }),
      prisma.product.count({
        where: { publishStatus: 'PUBLISHED', deletedAt: null, isAvailable: false },
      }),
      prisma.productImage.count({ where: { cacheStatus: 'CACHED', deletedAt: null } }),
      prisma.productImage.count({ where: { cacheStatus: 'PENDING', deletedAt: null } }),
      prisma.productImage.count({
        where: {
          cacheStatus: 'FAILED',
          deletedAt: null,
          product: { deletedAt: null, publishStatus: { not: 'ARCHIVED' } },
        },
      }),
      prisma.customPrintQuote.count({ where: { deletedAt: null } }),
      useFirestore
        ? listAllActiveFirestoreReviews()
            .then((rows) => rows.length)
            .catch(() => 0)
        : prisma.productReview.count({ where: { deletedAt: null } }),
      prisma.catalogSyncLog.findMany({ orderBy: { startedAt: 'desc' }, take: 20 }),
      prisma.catalogSyncLog.count({
        where: { status: 'FAILED', startedAt: { gte: last24h } },
      }),
      prisma.userSession.count({
        where: { revokedAt: null, expiresAt: { gt: now } },
      }),
      prisma.securityViolationLog.count({ where: { createdAt: { gte: last24h } } }),
      prisma.user.count({ where: { permanentlyBanned: true, deletedAt: null } }),
      useFirestore
        ? listAllAdminChats('ALL')
            .then((rows) => rows.filter((c) => c.status !== 'RESOLVED').length)
            .catch(() => 0)
        : prisma.chatThread.count({ where: { status: { not: 'RESOLVED' } } }),
    ]);

    const mem = process.memoryUsage();
    const memoryRssMb = Number((mem.rss / (1024 * 1024)).toFixed(1));
    const heapUsedMb = Number((mem.heapUsed / (1024 * 1024)).toFixed(1));
    const heapTotalMb = Number((mem.heapTotal / (1024 * 1024)).toFixed(1));

    const infra = await collectInfrastructureTelemetry({
      prisma,
      env,
      archivedProducts,
      failedImages,
      failedSync24h,
      memoryHeapUsedMb: heapUsedMb,
      memoryHeapTotalMb: heapTotalMb,
      forceRefresh,
    });

    if (env.NODE_ENV !== 'test' && infra.failover.active) {
      void runNeonToFirestoreOffload({ prisma, env, reason: 'auto_threshold' }).catch(() => {});
    }

    if (env.NODE_ENV !== 'test') {
      const criticalWarnings = infra.warnings.filter((w) => w.severity === 'critical');
      for (const warn of criticalWarnings) {
        if (shouldSendCriticalAlert(warn.id)) {
          void notifyStudioAdmins({
            prisma,
            title: `Infrastructure Alert: ${warn.title}`,
            body: `${warn.detail} Action: ${warn.actionHint}`,
            type: 'SYSTEM_HEALTH_ALERT',
            linkUrl: '/adminlim067',
            gateway: buildNotificationGatewayFromEnv(env),
          }).catch(() => {});
        }
      }
    }

    if (firestoreHealth.configured && !firestoreHealth.ok) {
      infra.warnings.unshift({
        id: 'firestore-unreachable',
        platform: 'firestore',
        severity: 'warning',
        title: 'Cloud Firestore connection degraded',
        detail: firestoreHealth.error ?? 'Unable to reach Firebase Cloud Firestore.',
        actionHint: 'Verify Firestore API status and FIREBASE_* service account env vars.',
      });
    }

    const lastSucceededSync = recentSyncLogs.find((l) => l.status === 'SUCCEEDED') ?? null;
    const lastFailedSync = recentSyncLogs.find((l) => l.status === 'FAILED') ?? null;
    const runs24h = recentSyncLogs.filter((l) => l.startedAt >= last24h).length;
    const hasCriticalWarning = infra.warnings.some((w) => w.severity === 'critical');
    const hasWarning = infra.warnings.some((w) => w.severity === 'warning');
    const overallStatus =
      !database.ok || hasCriticalWarning
        ? 'critical'
        : (redisHealth.configured && !redisHealth.ok) || hasWarning
        ? 'degraded'
        : 'healthy';

    return {
      status: overallStatus,
      timestamp: now.toISOString(),
      runtime: {
        environment: env.NODE_ENV,
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssMb,
        heapUsedMb,
        heapTotalMb,
        platform: process.platform,
      },
      services: {
        postgres: database,
        redis: redisHealth,
        firestore: firestoreHealth,
      },
      platforms: {
        neon: infra.neon,
        firestore: infra.firestore,
        vercel: infra.vercel,
        github: infra.github,
        fileStorage: infra.fileStorage,
      },
      failover: infra.failover,
      warnings: infra.warnings,
      catalog: {
        publishedProducts,
        archivedProducts,
        unavailableProducts,
        customQuotes,
        reviewsCount,
        images: {
          cached: cachedImages,
          pending: pendingImages,
          failed: failedImages,
        },
      },
      sync: {
        runs24h,
        failedRuns24h: failedSync24h,
        lastSucceededAt: lastSucceededSync?.finishedAt?.toISOString() ?? null,
        lastFailedAt: lastFailedSync?.startedAt.toISOString() ?? null,
        lastErrorMessage: lastFailedSync?.errorMessage ?? null,
        embeddedWorkerEnabled: env.ENABLE_EMBEDDED_WORKER,
        recurringSyncEnabled: env.ENABLE_RECURRING_SYNC,
        cronExpression: env.MAKERWORLD_SYNC_CRON,
        providers: {
          fetchlayerConfigured: Boolean(env.FETCHLAYER_API_KEY?.trim()),
          sketchfabConfigured: Boolean(env.SKETCHFAB_API_TOKEN?.trim()),
          thingiverseConfigured: Boolean(env.THINGIVERSE_API_TOKEN?.trim()),
        },
      },
      security: {
        requireAdminAuth: env.REQUIRE_ADMIN_AUTH,
        activeSessions,
        violations24h,
        bannedUsers,
        openSupportChats: openChats,
      },
    };
  });

  app.post('/api/v1/admin/system-health/clear-cache', async (request) => {
    ensureAdminAccess(request);
    invalidateAllCatalogCaches();
    return {
      cleared: true,
      clearedAt: new Date().toISOString(),
    };
  });

  app.post('/api/v1/admin/system-health/repair-images', async (request) => {
    ensureAdminAccess(request);
    const { batchLimit } = z
      .object({ batchLimit: z.coerce.number().int().min(1).max(80).default(35) })
      .parse(request.body ?? {});

    const failedRows = await prisma.productImage.findMany({
      where: { cacheStatus: 'FAILED', deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      take: batchLimit,
      select: {
        id: true,
        productId: true,
        sourceUrl: true,
        sortOrder: true,
        product: {
          select: {
            deletedAt: true,
            publishStatus: true,
            images: {
              where: { deletedAt: null, cacheStatus: 'CACHED' },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    let repaired = 0;
    let archivedDead = 0;
    let cursor = 0;
    const workers = Math.min(8, Math.max(1, failedRows.length));

    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (cursor < failedRows.length) {
          const row = failedRows[cursor++];
          const isArchivedProduct =
            !row.product ||
            row.product.deletedAt !== null ||
            row.product.publishStatus === 'ARCHIVED';
          if (isArchivedProduct) {
            await prisma.productImage.update({
              where: { id: row.id },
              data: { deletedAt: new Date() },
            });
            archivedDead += 1;
            continue;
          }

          try {
            await recoverMissingProductImage({
              prisma,
              imageId: row.id,
              sourceUrl: row.sourceUrl,
            });
            repaired += 1;
          } catch {
            // If product already has another cached image or this is an unreachable CDN asset, retire the failed slot
            if (row.product.images.length > 0 || row.sortOrder > 0) {
              await prisma.productImage.update({
                where: { id: row.id },
                data: { deletedAt: new Date() },
              });
              archivedDead += 1;
            }
          }
        }
      })
    );

    const remainingFailed = await prisma.productImage.count({
      where: {
        cacheStatus: 'FAILED',
        deletedAt: null,
        product: { deletedAt: null, publishStatus: { not: 'ARCHIVED' } },
      },
    });
    invalidateAllCatalogCaches();
    return {
      processed: failedRows.length,
      repaired,
      archivedDead,
      remainingFailed,
    };
  });

  app.post('/api/v1/admin/system-health/offload-to-firestore', async (request) => {
    ensureAdminAccess(request);
    const summary = await runNeonToFirestoreOffload({
      prisma,
      env,
      reason: 'manual',
    });
    return {
      ok: !summary.skippedReason,
      summary,
    };
  });

  // -------------------------------------------------------------------------
  // 2. ANALYTICS
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/analytics', async (request) => {
    ensureAdminAccess(request);
    const { days } = z
      .object({ days: z.coerce.number().int().min(7).max(90).default(14) })
      .parse(request.query);

    const now = new Date();
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - (days - 1));

    const analyticsBatch = await Promise.all([
      prisma.order.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
        include: {
          items: {
            select: {
              productId: true,
              productNameSnapshot: true,
              quantity: true,
              unitPricePaise: true,
              product: {
                select: {
                  slug: true,
                  category: { select: { slug: true, name: true } },
                },
              },
            },
          },
        },
      }),
      prisma.customPrintQuote.findMany({
        where: { deletedAt: null },
        select: { status: true, estimatedTotalPaise: true, createdAt: true },
      }),
      prisma.user.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          _count: { select: { orders: { where: { deletedAt: null } } } },
        },
      }),
      isFirestoreEnabledForEnv(env)
        ? listAllActiveFirestoreReviews()
            .then((rows) => rows.map((r) => ({ rating: Number(r.rating) })))
            .catch(() => [] as Array<{ rating: number }>)
        : prisma.productReview.findMany({
            where: { deletedAt: null },
            select: { rating: true },
          }),
      isFirestoreEnabledForEnv(env)
        ? listAllAdminChats('ALL')
            .then((rows) =>
              rows.map((c) => ({
                id: c.id,
                status: c.status,
                unreadAdminCount: c.unreadAdminCount,
                createdAt: new Date(c.createdAt),
              }))
            )
            .catch(
              () =>
                [] as Array<{
                  id: string;
                  status: string;
                  unreadAdminCount: number;
                  createdAt: Date;
                }>
            )
        : prisma.chatThread.findMany({
            select: { id: true, status: true, unreadAdminCount: true, createdAt: true },
          }),
      prisma.partnerLink.findMany({
        select: {
          clicksCount: true,
          conversionsCount: true,
          totalSalesPaise: true,
          totalCommissionPaise: true,
        },
      }),
      prisma.category.findMany({
        where: { deletedAt: null, isActive: true },
        include: {
          _count: {
            select: {
              products: { where: { publishStatus: 'PUBLISHED', deletedAt: null } },
            },
          },
        },
      }),
      prisma.storeVisitor?.findMany
        ? prisma.storeVisitor.findMany({
            select: {
              visitorKey: true,
              userId: true,
              firstVisitAt: true,
              lastVisitAt: true,
              visitCount: true,
            },
          })
        : Promise.resolve([]),
      prisma.storeAnalyticsEvent?.findMany
        ? prisma.storeAnalyticsEvent.findMany({
            where: { createdAt: { gte: start } },
            orderBy: { createdAt: 'desc' },
            take: 15000,
            select: {
              id: true,
              visitorKey: true,
              eventType: true,
              productId: true,
              productName: true,
              categorySlug: true,
              categoryName: true,
              searchQuery: true,
              quantity: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
      prisma.cartItem?.findMany
        ? prisma.cartItem.findMany({
            where: { deletedAt: null, savedForLater: false },
            select: {
              productId: true,
              quantity: true,
              product: { select: { name: true, slug: true } },
            },
          })
        : Promise.resolve([]),
      isFirestoreEnabledForEnv(env) && env.NODE_ENV !== 'test'
        ? listFirestoreOverflowAnalyticsEventsSince(start)
        : Promise.resolve([]),
    ]);

    const [
      orders,
      quotes,
      customers,
      reviews,
      chats,
      partnerLinks,
      categories,
      visitors,
      prismaAnalyticsEvents,
      activeCartItems,
      fsAnalyticsEvents,
    ] = analyticsBatch;

    type MergedAnalyticsEvent = {
      id: string;
      visitorKey: string;
      eventType: string;
      productId: string | null;
      productName: string | null;
      categorySlug: string | null;
      categoryName: string | null;
      searchQuery: string | null;
      quantity: number;
      createdAt: Date;
    };
    const dedupedEventsMap = new Map<string, MergedAnalyticsEvent>();
    for (const ev of prismaAnalyticsEvents) {
      dedupedEventsMap.set(ev.id, ev);
    }
    for (const ev of fsAnalyticsEvents) {
      if (!dedupedEventsMap.has(ev.id)) {
        dedupedEventsMap.set(ev.id, ev);
      }
    }
    const analyticsEvents = Array.from(dedupedEventsMap.values());

    const dayBuckets = new Map<
      string,
      {
        date: string;
        label: string;
        revenuePaise: number;
        ordersCount: number;
        quotesCount: number;
        chatsCount: number;
        newVisitorsCount: number;
        pageVisitsCount: number;
      }
    >();

    for (let i = 0; i < days; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      const key = formatDayKey(d);
      dayBuckets.set(key, {
        date: key,
        label: formatDayLabel(d),
        revenuePaise: 0,
        ordersCount: 0,
        quotesCount: 0,
        chatsCount: 0,
        newVisitorsCount: 0,
        pageVisitsCount: 0,
      });
    }

    const paymentMap = new Map<string, { method: string; count: number; revenuePaise: number }>();
    const statusMap = new Map<string, number>();
    const topProductMap = new Map<
      string,
      { key: string; name: string; unitsSold: number; revenuePaise: number }
    >();

    let nonCancelledOrders = 0;
    let totalRevenuePaise = 0;
    let paidOrdersCount = 0;
    let cancelledOrdersCount = 0;

    for (const order of orders) {
      statusMap.set(order.status, (statusMap.get(order.status) ?? 0) + 1);
      if (order.paymentStatus === 'PAID') paidOrdersCount += 1;
      if (order.status === 'CANCELLED') {
        cancelledOrdersCount += 1;
      } else {
        nonCancelledOrders += 1;
        totalRevenuePaise += order.totalAmountPaise;
        const pm = paymentMap.get(order.paymentMethod) ?? {
          method: order.paymentMethod,
          count: 0,
          revenuePaise: 0,
        };
        pm.count += 1;
        pm.revenuePaise += order.totalAmountPaise;
        paymentMap.set(order.paymentMethod, pm);

        for (const item of order.items) {
          const pKey = item.productId ?? item.productNameSnapshot;
          const existing = topProductMap.get(pKey) ?? {
            key: pKey,
            name: item.productNameSnapshot,
            unitsSold: 0,
            revenuePaise: 0,
          };
          existing.unitsSold += item.quantity;
          existing.revenuePaise += item.unitPricePaise * item.quantity;
          topProductMap.set(pKey, existing);
        }
      }

      const b = dayBuckets.get(formatDayKey(order.createdAt));
      if (b) {
        b.ordersCount += 1;
        if (order.status !== 'CANCELLED') {
          b.revenuePaise += order.totalAmountPaise;
        }
      }
    }

    let completedQuotesCount = 0;
    for (const q of quotes) {
      if (q.status === 'COMPLETED' || q.status === 'APPROVED') completedQuotesCount += 1;
      const b = dayBuckets.get(formatDayKey(q.createdAt));
      if (b) b.quotesCount += 1;
    }

    let openChatsCount = 0;
    let unreadAdminMessages = 0;
    for (const c of chats) {
      if (c.status !== 'RESOLVED') openChatsCount += 1;
      unreadAdminMessages += c.unreadAdminCount;
      const b = dayBuckets.get(formatDayKey(c.createdAt));
      if (b) b.chatsCount += 1;
    }

    const repeatCustomers = customers.filter((c) => c._count.orders > 1).length;
    const customersWithOrders = customers.filter((c) => c._count.orders > 0).length;
    const repeatRatePercent =
      customersWithOrders > 0
        ? Math.round((repeatCustomers / customersWithOrders) * 100)
        : 0;

    const ratingCounts = new Map<number, number>([
      [5, 0],
      [4, 0],
      [3, 0],
      [2, 0],
      [1, 0],
    ]);
    let ratingSum = 0;
    for (const r of reviews) {
      ratingSum += r.rating;
      ratingCounts.set(r.rating, (ratingCounts.get(r.rating) ?? 0) + 1);
    }

    // Storefront behavioral telemetry aggregation
    const todayKey = formatDayKey(now);
    let firstTimeVisitorsInPeriod = 0;
    let returningVisitorsInPeriod = 0;
    let todayNewVisitors = 0;
    let totalVisitsAllTime = 0;

    for (const v of visitors) {
      totalVisitsAllTime += v.visitCount;
      const isNewInPeriod = v.firstVisitAt >= start;
      if (isNewInPeriod) {
        firstTimeVisitorsInPeriod += 1;
        const b = dayBuckets.get(formatDayKey(v.firstVisitAt));
        if (b) b.newVisitorsCount += 1;
      }
      if (v.lastVisitAt >= start && !isNewInPeriod) {
        returningVisitorsInPeriod += 1;
      }
      if (formatDayKey(v.firstVisitAt) === todayKey) {
        todayNewVisitors += 1;
      }
    }

    const activeCartMap = new Map<string, { name: string; activeCartUnits: number }>();
    for (const ci of activeCartItems) {
      const curr = activeCartMap.get(ci.productId) ?? {
        name: ci.product.name,
        activeCartUnits: 0,
      };
      curr.activeCartUnits += ci.quantity;
      activeCartMap.set(ci.productId, curr);
    }

    const productClickMap = new Map<
      string,
      { id: string; name: string; clicks: number; uniqueVisitorKeys: Set<string> }
    >();
    const cartAddMap = new Map<
      string,
      { id: string; name: string; addToCartCount: number; buyNowCount: number; totalQtyAdded: number }
    >();
    const categoryClickMap = new Map<
      string,
      { slug: string; name: string; clicks: number; uniqueVisitorKeys: Set<string> }
    >();
    const searchQueryMap = new Map<
      string,
      { query: string; searches: number; uniqueVisitorKeys: Set<string> }
    >();

    let pageVisitsInPeriod = 0;
    let productClicksInPeriod = 0;
    let categoryClicksInPeriod = 0;
    let searchesInPeriod = 0;
    let cartAddsInPeriod = 0;
    let buyNowClicksInPeriod = 0;
    let wishlistAddsInPeriod = 0;
    let checkoutStartsInPeriod = 0;

    for (const ev of analyticsEvents) {
      if (ev.eventType === 'PAGE_VISIT') {
        pageVisitsInPeriod += 1;
        const b = dayBuckets.get(formatDayKey(ev.createdAt));
        if (b) b.pageVisitsCount += 1;
      } else if (ev.eventType === 'PRODUCT_VIEW') {
        productClicksInPeriod += 1;
        const pKey = ev.productId ?? ev.productName;
        if (pKey) {
          const entry = productClickMap.get(pKey) ?? {
            id: pKey,
            name: ev.productName ?? 'Product',
            clicks: 0,
            uniqueVisitorKeys: new Set<string>(),
          };
          entry.clicks += 1;
          entry.uniqueVisitorKeys.add(ev.visitorKey);
          productClickMap.set(pKey, entry);
        }
      } else if (ev.eventType === 'CATEGORY_CLICK') {
        categoryClicksInPeriod += 1;
        const cKey = ev.categorySlug ?? ev.categoryName;
        if (cKey) {
          const entry = categoryClickMap.get(cKey) ?? {
            slug: ev.categorySlug ?? cKey,
            name: ev.categoryName ?? cKey,
            clicks: 0,
            uniqueVisitorKeys: new Set<string>(),
          };
          entry.clicks += 1;
          entry.uniqueVisitorKeys.add(ev.visitorKey);
          categoryClickMap.set(cKey, entry);
        }
      } else if (ev.eventType === 'SEARCH_QUERY') {
        searchesInPeriod += 1;
        const q = ev.searchQuery?.trim().toLowerCase();
        if (q) {
          const entry = searchQueryMap.get(q) ?? {
            query: q,
            searches: 0,
            uniqueVisitorKeys: new Set<string>(),
          };
          entry.searches += 1;
          entry.uniqueVisitorKeys.add(ev.visitorKey);
          searchQueryMap.set(q, entry);
        }
      } else if (ev.eventType === 'ADD_TO_CART' || ev.eventType === 'BUY_NOW') {
        if (ev.eventType === 'ADD_TO_CART') cartAddsInPeriod += 1;
        else buyNowClicksInPeriod += 1;
        const pKey = ev.productId ?? ev.productName;
        if (pKey) {
          const entry = cartAddMap.get(pKey) ?? {
            id: pKey,
            name: ev.productName ?? 'Product',
            addToCartCount: 0,
            buyNowCount: 0,
            totalQtyAdded: 0,
          };
          if (ev.eventType === 'ADD_TO_CART') entry.addToCartCount += 1;
          else entry.buyNowCount += 1;
          entry.totalQtyAdded += ev.quantity;
          cartAddMap.set(pKey, entry);
        }
      } else if (ev.eventType === 'WISHLIST_ADD') {
        wishlistAddsInPeriod += 1;
      } else if (ev.eventType === 'CHECKOUT_START') {
        checkoutStartsInPeriod += 1;
      }
    }

    // Ensure items already sitting in active DB carts also show in mostAddedToCart
    for (const [productId, active] of activeCartMap.entries()) {
      if (!cartAddMap.has(productId)) {
        cartAddMap.set(productId, {
          id: productId,
          name: active.name,
          addToCartCount: 0,
          buyNowCount: 0,
          totalQtyAdded: active.activeCartUnits,
        });
      }
    }

    // Category units sold from orders
    const categorySalesMap = new Map<string, number>();
    for (const order of orders) {
      if (order.status === 'CANCELLED') continue;
      for (const item of order.items) {
        const slug = item.product?.category?.slug;
        if (slug) {
          categorySalesMap.set(slug, (categorySalesMap.get(slug) ?? 0) + item.quantity);
        }
      }
    }

    return {
      periodDays: days,
      summary: {
        revenueInr: Math.round(totalRevenuePaise / 100),
        ordersCount: orders.length,
        paidOrdersCount,
        cancelledOrdersCount,
        averageOrderValueInr:
          nonCancelledOrders > 0
            ? Math.round(totalRevenuePaise / nonCancelledOrders / 100)
            : 0,
        quotesCount: quotes.length,
        completedQuotesCount,
        totalCustomers: customers.length,
        repeatCustomers,
        repeatRatePercent,
        avgReviewRating:
          reviews.length > 0 ? Number((ratingSum / reviews.length).toFixed(2)) : 0,
        totalReviews: reviews.length,
        openChatsCount,
        totalChatsCount: chats.length,
        unreadAdminMessages,
        partnerClicks: partnerLinks.reduce((s, p) => s + p.clicksCount, 0),
        partnerConversions: partnerLinks.reduce((s, p) => s + p.conversionsCount, 0),
        partnerSalesInr: Math.round(
          partnerLinks.reduce((s, p) => s + p.totalSalesPaise, 0) / 100
        ),
        partnerCommissionInr: Math.round(
          partnerLinks.reduce((s, p) => s + p.totalCommissionPaise, 0) / 100
        ),
      },
      visitorStats: {
        totalUniqueVisitors: visitors.length,
        firstTimeVisitorsInPeriod,
        returningVisitorsInPeriod,
        todayNewVisitors,
        totalVisitsAllTime,
        pageVisitsInPeriod,
        productClicksInPeriod,
        categoryClicksInPeriod,
        searchesInPeriod,
        cartAddsInPeriod,
        buyNowClicksInPeriod,
        wishlistAddsInPeriod,
        checkoutStartsInPeriod,
      },
      dailySeries: Array.from(dayBuckets.values()).map((d) => ({
        date: d.date,
        label: d.label,
        revenueInr: Math.round(d.revenuePaise / 100),
        ordersCount: d.ordersCount,
        quotesCount: d.quotesCount,
        chatsCount: d.chatsCount,
        newVisitorsCount: d.newVisitorsCount,
        pageVisitsCount: d.pageVisitsCount,
      })),
      paymentBreakdown: Array.from(paymentMap.values()).map((pm) => ({
        method: pm.method,
        count: pm.count,
        revenueInr: Math.round(pm.revenuePaise / 100),
      })),
      statusBreakdown: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      topProducts: Array.from(topProductMap.values())
        .sort((a, b) => b.unitsSold - a.unitsSold || b.revenuePaise - a.revenuePaise)
        .slice(0, 10)
        .map((p) => ({
          id: p.key,
          name: p.name,
          unitsSold: p.unitsSold,
          revenueInr: Math.round(p.revenuePaise / 100),
        })),
      mostAddedToCart: Array.from(cartAddMap.values())
        .map((item) => ({
          id: item.id,
          name: item.name,
          addToCartCount: item.addToCartCount,
          buyNowCount: item.buyNowCount,
          totalQtyAdded: item.totalQtyAdded,
          activeCartUnits: activeCartMap.get(item.id)?.activeCartUnits ?? 0,
        }))
        .sort(
          (a, b) =>
            b.addToCartCount +
            b.buyNowCount +
            b.activeCartUnits -
            (a.addToCartCount + a.buyNowCount + a.activeCartUnits)
        )
        .slice(0, 10),
      mostClickedProducts: Array.from(productClickMap.values())
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 10)
        .map((p) => ({
          id: p.id,
          name: p.name,
          clicks: p.clicks,
          uniqueVisitors: p.uniqueVisitorKeys.size,
        })),
      mostClickedCategories: categories
        .map((c) => {
          const tracked = categoryClickMap.get(c.slug);
          return {
            slug: c.slug,
            name: c.name,
            clicks: tracked?.clicks ?? 0,
            uniqueVisitors: tracked?.uniqueVisitorKeys.size ?? 0,
            unitsSold: categorySalesMap.get(c.slug) ?? 0,
            productCount: c._count.products,
          };
        })
        .sort((a, b) => b.clicks - a.clicks || b.unitsSold - a.unitsSold || b.productCount - a.productCount)
        .slice(0, 10),
      topSearchQueries: Array.from(searchQueryMap.values())
        .sort((a, b) => b.searches - a.searches)
        .slice(0, 12)
        .map((q) => ({
          query: q.query,
          searches: q.searches,
          uniqueVisitors: q.uniqueVisitorKeys.size,
        })),
      topCategories: categories
        .sort((a, b) => b._count.products - a._count.products)
        .slice(0, 8)
        .map((c) => ({
          slug: c.slug,
          name: c.name,
          productCount: c._count.products,
        })),
      ratingDistribution: [5, 4, 3, 2, 1].map((stars) => ({
        stars,
        count: ratingCounts.get(stars) ?? 0,
      })),
    };
  });

  // -------------------------------------------------------------------------
  // 3. CHATS (Cloud Firestore when configured, Prisma fallback)
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/chats', async (request) => {
    ensureAdminAccess(request);
    const { status } = z
      .object({
        status: z.enum(['ALL', 'OPEN', 'PENDING', 'RESOLVED']).default('ALL'),
      })
      .parse(request.query);

    if (isFirestoreEnabledForEnv(env)) {
      const threads = await listAllAdminChats(status);
      return {
        items: threads.map((t) => {
          const lastMsg = t.messages[t.messages.length - 1];
          return {
            id: t.id,
            customerName: t.customerName,
            customerPhone: t.customerPhone,
            customerEmail: t.customerEmail,
            subject: t.subject,
            channel: t.channel,
            status: t.status,
            unreadAdminCount: t.unreadAdminCount,
            messagesCount: t.messages.length,
            lastMessagePreview: lastMsg?.body ?? '',
            lastMessageSender: lastMsg?.senderType ?? null,
            lastMessageAt: t.lastMessageAt,
            createdAt: t.createdAt,
          };
        }),
      };
    }

    const threads = await prisma.chatThread.findMany({
      where: status === 'ALL' ? undefined : { status },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: { select: { messages: true } },
      },
    });

    return {
      items: threads.map((t) => ({
        id: t.id,
        customerName: t.customerName,
        customerPhone: t.customerPhone,
        customerEmail: t.customerEmail,
        subject: t.subject,
        channel: t.channel,
        status: t.status,
        unreadAdminCount: t.unreadAdminCount,
        messagesCount: t._count.messages,
        lastMessagePreview: t.messages[0]?.body ?? '',
        lastMessageSender: t.messages[0]?.senderType ?? null,
        lastMessageAt: t.lastMessageAt.toISOString(),
        createdAt: t.createdAt.toISOString(),
      })),
    };
  });

  app.get('/api/v1/admin/chats/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);

    if (isFirestoreEnabledForEnv(env)) {
      const fsThread = await getFirestoreChatById(id);
      if (!fsThread) {
        throw new AppError('Chat conversation not found', 404, 'CHAT_NOT_FOUND');
      }
      if (fsThread.unreadAdminCount > 0) {
        await updateFirestoreChatThread(id, { unreadAdminCount: 0 });
      }
      return {
        thread: {
          id: fsThread.id,
          customerName: fsThread.customerName,
          customerPhone: fsThread.customerPhone,
          customerEmail: fsThread.customerEmail,
          subject: fsThread.subject,
          channel: fsThread.channel,
          status: fsThread.status,
          unreadAdminCount: 0,
          lastMessageAt: fsThread.lastMessageAt,
          createdAt: fsThread.createdAt,
          messages: fsThread.messages.map((m) => ({
            id: m.id,
            senderType: m.senderType,
            senderName: m.senderName,
            body: m.body,
            createdAt: m.createdAt,
          })),
        },
      };
    }

    const thread = await prisma.chatThread.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!thread) {
      throw new AppError('Chat conversation not found', 404, 'CHAT_NOT_FOUND');
    }

    if (thread.unreadAdminCount > 0) {
      await prisma.chatThread.update({
        where: { id },
        data: { unreadAdminCount: 0 },
      });
    }

    return {
      thread: {
        id: thread.id,
        customerName: thread.customerName,
        customerPhone: thread.customerPhone,
        customerEmail: thread.customerEmail,
        subject: thread.subject,
        channel: thread.channel,
        status: thread.status,
        unreadAdminCount: 0,
        lastMessageAt: thread.lastMessageAt.toISOString(),
        createdAt: thread.createdAt.toISOString(),
        messages: thread.messages.map((m) => ({
          id: m.id,
          senderType: m.senderType,
          senderName: m.senderName,
          body: m.body,
          createdAt: m.createdAt.toISOString(),
        })),
      },
    };
  });

  app.post('/api/v1/admin/chats', async (request, reply) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        customerName: z.string().trim().min(2).max(160),
        customerPhone: z.string().trim().max(32).optional(),
        customerEmail: z.string().trim().email().max(255).optional(),
        subject: z.string().trim().min(2).max(200),
        channel: z.string().trim().max(40).default('ADMIN_OUTBOUND'),
        message: z.string().trim().min(1).max(2000),
      })
      .parse(request.body);

    if (isFirestoreEnabledForEnv(env)) {
      const thread = await createFirestoreChatThread({
        customerName: body.customerName,
        customerPhone: body.customerPhone || null,
        customerEmail: body.customerEmail || null,
        subject: body.subject,
        channel: body.channel,
        status: 'OPEN',
        unreadAdminCount: 0,
        initialSenderType: 'ADMIN',
        initialSenderName: 'Printora Concierge',
        initialBody: body.message,
      });
      return reply.status(201).send({ thread });
    }

    const now = new Date();
    const thread = await prisma.chatThread.create({
      data: {
        customerName: body.customerName,
        customerPhone: body.customerPhone || null,
        customerEmail: body.customerEmail || null,
        subject: body.subject,
        channel: body.channel,
        status: 'OPEN',
        unreadAdminCount: 0,
        lastMessageAt: now,
        messages: {
          create: {
            senderType: 'ADMIN',
            senderName: 'Printora Concierge',
            body: body.message,
          },
        },
      },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    return reply.status(201).send({ thread });
  });

  app.post('/api/v1/admin/chats/:id/messages', async (request, reply) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        body: z.string().trim().min(1).max(2000),
        senderName: z.string().trim().max(160).default('Printora Studio'),
        status: z.enum(['OPEN', 'PENDING', 'RESOLVED']).optional(),
      })
      .parse(request.body);

    if (isFirestoreEnabledForEnv(env)) {
      const appended = await appendFirestoreChatMessage({
        threadId: id,
        senderType: 'ADMIN',
        senderName: body.senderName,
        body: body.body,
        nextStatus: body.status,
        resetUnreadAdmin: true,
      });
      if (!appended) {
        throw new AppError('Chat conversation not found', 404, 'CHAT_NOT_FOUND');
      }
      return reply.status(201).send({
        message: {
          id: appended.message.id,
          senderType: appended.message.senderType,
          senderName: appended.message.senderName,
          body: appended.message.body,
          createdAt: appended.message.createdAt,
        },
      });
    }

    const thread = await prisma.chatThread.findUnique({ where: { id } });
    if (!thread) {
      throw new AppError('Chat conversation not found', 404, 'CHAT_NOT_FOUND');
    }

    const now = new Date();
    const [message] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          threadId: id,
          senderType: 'ADMIN',
          senderName: body.senderName,
          body: body.body,
        },
      }),
      prisma.chatThread.update({
        where: { id },
        data: {
          lastMessageAt: now,
          unreadAdminCount: 0,
          status: body.status ?? (thread.status === 'RESOLVED' ? 'OPEN' : thread.status),
        },
      }),
    ]);

    return reply.status(201).send({
      message: {
        id: message.id,
        senderType: message.senderType,
        senderName: message.senderName,
        body: message.body,
        createdAt: message.createdAt.toISOString(),
      },
    });
  });

  app.patch('/api/v1/admin/chats/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        status: z.enum(['OPEN', 'PENDING', 'RESOLVED']).optional(),
        subject: z.string().trim().min(2).max(200).optional(),
      })
      .parse(request.body);

    if (isFirestoreEnabledForEnv(env)) {
      const updatedFs = await updateFirestoreChatThread(id, {
        ...(body.status ? { status: body.status } : {}),
        ...(body.subject ? { subject: body.subject } : {}),
        unreadAdminCount: 0,
      });
      if (!updatedFs) {
        throw new AppError('Chat conversation not found', 404, 'CHAT_NOT_FOUND');
      }
      return {
        thread: {
          id: updatedFs.id,
          status: updatedFs.status,
          subject: updatedFs.subject,
        },
      };
    }

    const updated = await prisma.chatThread.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.subject ? { subject: body.subject } : {}),
        unreadAdminCount: 0,
      },
    });

    return {
      thread: {
        id: updated.id,
        status: updated.status,
        subject: updated.subject,
      },
    };
  });

  // -------------------------------------------------------------------------
  // 4. FEEDBACK & LEADS
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/feedback-leads', async (request) => {
    ensureAdminAccess(request);
    const useFirestore = isFirestoreEnabledForEnv(env);
    const [prismaLeads, fsOverflowLeads, prismaReviews, fsRawReviews] = await Promise.all([
      prisma.feedbackLead.findMany({
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      useFirestore && env.NODE_ENV !== 'test' ? listFirestoreOverflowLeads() : Promise.resolve([]),
      useFirestore
        ? Promise.resolve([])
        : prisma.productReview.findMany({
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
            take: 100,
            include: {
              product: { select: { id: true, name: true, slug: true } },
              user: { select: { fullName: true, phone: true } },
            },
          }),
      useFirestore ? listAllActiveFirestoreReviews().catch(() => []) : Promise.resolve([]),
    ]);

    const mergedLeadsMap = new Map<
      string,
      {
        id: string;
        type: string;
        name: string;
        phone: string | null;
        email: string | null;
        companyOrCity: string | null;
        subject: string;
        message: string;
        rating: number | null;
        sourcePage: string | null;
        status: string;
        adminNotes: string | null;
        createdAt: Date;
        updatedAt: Date;
      }
    >();
    for (const l of prismaLeads) {
      mergedLeadsMap.set(l.id, l);
    }
    for (const fl of fsOverflowLeads) {
      if (!mergedLeadsMap.has(fl.id)) {
        mergedLeadsMap.set(fl.id, {
          ...fl,
          createdAt: new Date(fl.createdAt),
          updatedAt: new Date(fl.updatedAt),
        });
      }
    }
    const leads = Array.from(mergedLeadsMap.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 200);

    let formattedReviews: Array<{
      id: string;
      productId: string;
      productName: string;
      productSlug: string;
      customerName: string;
      customerPhone: string | null;
      rating: number;
      title: string;
      comment: string;
      variantLabel: string | null;
      verifiedPurchase: boolean;
      createdAt: string;
    }>;

    if (useFirestore) {
      const sortedReviews = [...fsRawReviews]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100);
      const productIds = Array.from(new Set(sortedReviews.map((r) => r.productId)));
      const userIds = Array.from(new Set(sortedReviews.map((r) => r.userId)));
      const [products, users] = await Promise.all([
        productIds.length > 0
          ? prisma.product.findMany({
              where: { id: { in: productIds } },
              select: { id: true, name: true, slug: true },
            })
          : Promise.resolve([]),
        userIds.length > 0
          ? prisma.user.findMany({
              where: { id: { in: userIds } },
              select: { id: true, phone: true },
            })
          : Promise.resolve([]),
      ]);
      const productMap = new Map(products.map((p) => [p.id, p]));
      const userPhoneMap = new Map(users.map((u) => [u.id, u.phone]));
      formattedReviews = sortedReviews.map((r) => {
        const prod = productMap.get(r.productId);
        return {
          id: r.id,
          productId: r.productId,
          productName: prod?.name ?? 'Product',
          productSlug: prod?.slug ?? r.productId,
          customerName: r.userName,
          customerPhone: userPhoneMap.get(r.userId) ?? null,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          variantLabel: r.variantLabel,
          verifiedPurchase: r.isVerifiedPurchase,
          createdAt: r.createdAt,
        };
      });
    } else {
      formattedReviews = prismaReviews.map((r) => ({
        id: r.id,
        productId: r.product.id,
        productName: r.product.name,
        productSlug: r.product.slug,
        customerName: r.user.fullName,
        customerPhone: r.user.phone,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        variantLabel: r.variantLabel,
        verifiedPurchase: r.isVerifiedPurchase,
        createdAt: r.createdAt.toISOString(),
      }));
    }

    const avgRating =
      formattedReviews.length > 0
        ? Number(
            (
              formattedReviews.reduce((sum, r) => sum + Number(r.rating), 0) /
              formattedReviews.length
            ).toFixed(2)
          )
        : 0;

    return {
      stats: {
        totalLeads: leads.length,
        newLeads: leads.filter((l) => l.status === 'NEW').length,
        bulkInquiries: leads.filter((l) => l.type === 'BULK_INQUIRY').length,
        totalReviews: formattedReviews.length,
        averageRating: avgRating,
      },
      leads: leads.map((l) => ({
        id: l.id,
        type: l.type,
        name: l.name,
        phone: l.phone,
        email: l.email,
        companyOrCity: l.companyOrCity,
        subject: l.subject,
        message: l.message,
        rating: l.rating,
        sourcePage: l.sourcePage,
        status: l.status,
        adminNotes: l.adminNotes,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
      })),
      reviews: formattedReviews,
    };
  });

  app.post('/api/v1/admin/feedback-leads', async (request, reply) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        type: z.enum(['LEAD', 'FEEDBACK', 'BULK_INQUIRY', 'SUPPORT']).default('LEAD'),
        name: z.string().trim().min(2).max(160),
        phone: z.string().trim().max(32).optional(),
        email: z.string().trim().email().max(255).optional(),
        companyOrCity: z.string().trim().max(160).optional(),
        subject: z.string().trim().min(2).max(200),
        message: z.string().trim().min(2).max(3000),
        rating: z.coerce.number().int().min(1).max(5).optional(),
        status: z
          .enum(['NEW', 'CONTACTED', 'QUALIFIED', 'RESOLVED', 'ARCHIVED'])
          .default('NEW'),
        adminNotes: z.string().trim().max(1000).optional(),
      })
      .parse(request.body);

    const lead = await prisma.feedbackLead.create({
      data: {
        type: body.type,
        name: body.name,
        phone: body.phone || null,
        email: body.email || null,
        companyOrCity: body.companyOrCity || null,
        subject: body.subject,
        message: body.message,
        rating: body.rating ?? null,
        sourcePage: '/adminlim067',
        status: body.status,
        adminNotes: body.adminNotes || null,
      },
    });

    return reply.status(201).send({
      lead: {
        ...lead,
        createdAt: lead.createdAt.toISOString(),
        updatedAt: lead.updatedAt.toISOString(),
      },
    });
  });

  app.patch('/api/v1/admin/feedback-leads/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        status: z
          .enum(['NEW', 'CONTACTED', 'QUALIFIED', 'RESOLVED', 'ARCHIVED'])
          .optional(),
        type: z.enum(['LEAD', 'FEEDBACK', 'BULK_INQUIRY', 'SUPPORT']).optional(),
        adminNotes: z.string().trim().max(2000).optional().nullable(),
      })
      .parse(request.body);

    const existingPrismaLead = await prisma.feedbackLead.findUnique({ where: { id } });
    if (!existingPrismaLead && isFirestoreEnabledForEnv(env)) {
      const updatedFs = await updateFirestoreOverflowLead(id, {
        ...(body.status ? { status: body.status } : {}),
        ...(body.type ? { type: body.type } : {}),
        ...(body.adminNotes !== undefined ? { adminNotes: body.adminNotes } : {}),
      });
      if (!updatedFs) {
        throw new AppError('Lead not found', 404, 'LEAD_NOT_FOUND');
      }
      return { lead: updatedFs };
    }

    const updated = await prisma.feedbackLead.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.type ? { type: body.type } : {}),
        ...(body.adminNotes !== undefined ? { adminNotes: body.adminNotes } : {}),
      },
    });

    return {
      lead: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    };
  });

  app.delete('/api/v1/admin/feedback-leads/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const existingPrismaLead = await prisma.feedbackLead.findUnique({ where: { id } });
    if (!existingPrismaLead && isFirestoreEnabledForEnv(env)) {
      await deleteFirestoreOverflowLead(id);
      return { deleted: true, id };
    }
    await prisma.feedbackLead.delete({ where: { id } });
    return { deleted: true, id };
  });

  // -------------------------------------------------------------------------
  // 5. PARTNER LINKS & EARNINGS
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/partners', async (request) => {
    ensureAdminAccess(request);
    const partners = await prisma.partnerLink.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        conversions: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    const summary = partners.reduce(
      (acc, p) => {
        acc.totalPartners += 1;
        if (p.isActive) acc.activePartners += 1;
        acc.totalClicks += p.clicksCount;
        acc.totalConversions += p.conversionsCount;
        acc.totalSalesPaise += p.totalSalesPaise;
        acc.totalCommissionPaise += p.totalCommissionPaise;
        acc.paidCommissionPaise += p.paidCommissionPaise;
        return acc;
      },
      {
        totalPartners: 0,
        activePartners: 0,
        totalClicks: 0,
        totalConversions: 0,
        totalSalesPaise: 0,
        totalCommissionPaise: 0,
        paidCommissionPaise: 0,
      }
    );

    return {
      summary: {
        totalPartners: summary.totalPartners,
        activePartners: summary.activePartners,
        totalClicks: summary.totalClicks,
        totalConversions: summary.totalConversions,
        totalSalesInr: Math.round(summary.totalSalesPaise / 100),
        totalCommissionEarnedInr: Math.round(summary.totalCommissionPaise / 100),
        totalPaidOutInr: Math.round(summary.paidCommissionPaise / 100),
        pendingPayoutInr: Math.max(
          0,
          Math.round((summary.totalCommissionPaise - summary.paidCommissionPaise) / 100)
        ),
      },
      items: partners.map((p) => {
        const totalCommissionInr = Math.round(p.totalCommissionPaise / 100);
        const paidOutInr = Math.round(p.paidCommissionPaise / 100);
        return {
          id: p.id,
          partnerName: p.partnerName,
          partnerEmail: p.partnerEmail,
          partnerPhone: p.partnerPhone,
          code: p.code,
          targetPath: p.targetPath,
          commissionPercent: Number(p.commissionPercent),
          customerDiscountPercent: p.customerDiscountPercent,
          clicksCount: p.clicksCount,
          conversionsCount: p.conversionsCount,
          conversionRatePercent:
            p.clicksCount > 0
              ? Number(((p.conversionsCount / p.clicksCount) * 100).toFixed(1))
              : 0,
          totalSalesInr: Math.round(p.totalSalesPaise / 100),
          totalCommissionInr,
          paidOutInr,
          pendingPayoutInr: Math.max(0, totalCommissionInr - paidOutInr),
          isActive: p.isActive,
          notes: p.notes,
          lastClickAt: p.lastClickAt?.toISOString() ?? null,
          createdAt: p.createdAt.toISOString(),
          recentConversions: p.conversions.map((c) => ({
            id: c.id,
            orderNumber: c.orderNumber,
            orderAmountInr: Math.round(c.orderAmountPaise / 100),
            commissionInr: Math.round(c.commissionPaise / 100),
            status: c.status,
            note: c.note,
            createdAt: c.createdAt.toISOString(),
          })),
        };
      }),
    };
  });

  app.post('/api/v1/admin/partners', async (request, reply) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        partnerName: z.string().trim().min(2).max(160),
        partnerEmail: z.string().trim().email().max(255).optional(),
        partnerPhone: z.string().trim().max(32).optional(),
        code: z
          .string()
          .trim()
          .min(2)
          .max(64)
          .transform((v) =>
            v
              .toUpperCase()
              .replace(/[^A-Z0-9_-]/g, '-')
              .replace(/-+/g, '-')
          ),
        targetPath: z.string().trim().min(1).max(300).default('/shop'),
        commissionPercent: z.coerce.number().min(0).max(50).default(10),
        customerDiscountPercent: z.coerce.number().int().min(0).max(50).default(0),
        notes: z.string().trim().max(1000).optional(),
      })
      .parse(request.body);

    const existing = await prisma.partnerLink.findUnique({ where: { code: body.code } });
    if (existing) {
      throw new AppError(
        `Partner code "${body.code}" already exists. Choose a unique code.`,
        409,
        'PARTNER_CODE_EXISTS'
      );
    }

    const partner = await prisma.partnerLink.create({
      data: {
        partnerName: body.partnerName,
        partnerEmail: body.partnerEmail || null,
        partnerPhone: body.partnerPhone || null,
        code: body.code,
        targetPath: body.targetPath.startsWith('/') ? body.targetPath : `/${body.targetPath}`,
        commissionPercent: body.commissionPercent,
        customerDiscountPercent: body.customerDiscountPercent,
        notes: body.notes || null,
        isActive: true,
      },
    });

    return reply.status(201).send({ partner });
  });

  app.patch('/api/v1/admin/partners/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        partnerName: z.string().trim().min(2).max(160).optional(),
        partnerEmail: z.string().trim().email().max(255).optional().nullable(),
        partnerPhone: z.string().trim().max(32).optional().nullable(),
        targetPath: z.string().trim().min(1).max(300).optional(),
        commissionPercent: z.coerce.number().min(0).max(50).optional(),
        customerDiscountPercent: z.coerce.number().int().min(0).max(50).optional(),
        isActive: z.boolean().optional(),
        notes: z.string().trim().max(1000).optional().nullable(),
      })
      .parse(request.body);

    const partner = await prisma.partnerLink.update({
      where: { id },
      data: {
        ...(body.partnerName !== undefined ? { partnerName: body.partnerName } : {}),
        ...(body.partnerEmail !== undefined ? { partnerEmail: body.partnerEmail } : {}),
        ...(body.partnerPhone !== undefined ? { partnerPhone: body.partnerPhone } : {}),
        ...(body.targetPath !== undefined
          ? {
              targetPath: body.targetPath.startsWith('/')
                ? body.targetPath
                : `/${body.targetPath}`,
            }
          : {}),
        ...(body.commissionPercent !== undefined
          ? { commissionPercent: body.commissionPercent }
          : {}),
        ...(body.customerDiscountPercent !== undefined
          ? { customerDiscountPercent: body.customerDiscountPercent }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
    });

    return { partner };
  });

  app.delete('/api/v1/admin/partners/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    await prisma.partnerLink.delete({ where: { id } });
    return { deleted: true, id };
  });

  app.post('/api/v1/admin/partners/:id/conversions', async (request, reply) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        orderNumber: z.string().trim().min(2).max(48),
        orderAmountInr: z.coerce.number().int().min(1).max(10_000_000),
        note: z.string().trim().max(300).optional(),
      })
      .parse(request.body);

    const partner = await prisma.partnerLink.findUnique({ where: { id } });
    if (!partner) {
      throw new AppError('Partner link not found', 404, 'PARTNER_NOT_FOUND');
    }

    const orderAmountPaise = body.orderAmountInr * 100;
    const commissionPaise = Math.round(
      (orderAmountPaise * Number(partner.commissionPercent)) / 100
    );

    const [conversion] = await prisma.$transaction([
      prisma.partnerConversion.create({
        data: {
          partnerLinkId: id,
          orderNumber: body.orderNumber,
          orderAmountPaise,
          commissionPaise,
          status: 'APPROVED',
          note: body.note || 'Admin logged sale',
        },
      }),
      prisma.partnerLink.update({
        where: { id },
        data: {
          conversionsCount: { increment: 1 },
          totalSalesPaise: { increment: orderAmountPaise },
          totalCommissionPaise: { increment: commissionPaise },
        },
      }),
    ]);

    return reply.status(201).send({ conversion });
  });

  app.post('/api/v1/admin/partners/:id/payout', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        amountInr: z.coerce.number().int().min(1).max(10_000_000),
      })
      .parse(request.body);

    const partner = await prisma.partnerLink.findUnique({ where: { id } });
    if (!partner) {
      throw new AppError('Partner link not found', 404, 'PARTNER_NOT_FOUND');
    }

    const nextPaidPaise = Math.min(
      partner.totalCommissionPaise,
      partner.paidCommissionPaise + body.amountInr * 100
    );

    const updated = await prisma.partnerLink.update({
      where: { id },
      data: { paidCommissionPaise: nextPaidPaise },
    });

    return {
      updated: true,
      paidOutInr: Math.round(updated.paidCommissionPaise / 100),
      pendingPayoutInr: Math.max(
        0,
        Math.round((updated.totalCommissionPaise - updated.paidCommissionPaise) / 100)
      ),
    };
  });

  // -------------------------------------------------------------------------
  // 6. SETTINGS & ADMIN NOTIFICATIONS GATEWAY
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/notifications', async (request) => {
    ensureAdminAccess(request);
    const [recentOrders, recentQuotes, openChats, newLeads] = await Promise.all([
      prisma.order.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          totalAmountPaise: true,
          createdAt: true,
        },
      }),
      prisma.customPrintQuote.findMany({
        where: { deletedAt: null, status: { in: ['SUBMITTED', 'QUOTED'] } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          quoteNumber: true,
          fileName: true,
          status: true,
          estimatedTotalPaise: true,
          createdAt: true,
        },
      }),
      isFirestoreEnabledForEnv(env)
        ? listAllAdminChats('OPEN')
            .then((rows) =>
              rows.slice(0, 6).map((c) => ({
                id: c.id,
                customerName: c.customerName,
                subject: c.subject,
                unreadAdminCount: c.unreadAdminCount,
                lastMessageAt: new Date(c.lastMessageAt),
              }))
            )
            .catch(
              () =>
                [] as Array<{
                  id: string;
                  customerName: string;
                  subject: string;
                  unreadAdminCount: number;
                  lastMessageAt: Date;
                }>
            )
        : prisma.chatThread.findMany({
            where: { status: 'OPEN' },
            orderBy: { lastMessageAt: 'desc' },
            take: 6,
            select: {
              id: true,
              customerName: true,
              subject: true,
              unreadAdminCount: true,
              lastMessageAt: true,
            },
          }),
      prisma.feedbackLead.findMany({
        where: { status: 'NEW' },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: { id: true, name: true, type: true, subject: true, createdAt: true },
      }),
    ]);

    const items: Array<{
      id: string;
      kind: 'ORDER' | 'PAYMENT' | 'QUOTE' | 'CHAT' | 'LEAD';
      title: string;
      body: string;
      tab: 'orders' | 'quotes' | 'analytics' | 'feedback';
      createdAt: string;
      unread: boolean;
    }> = [];

    for (const o of recentOrders) {
      items.push({
        id: `order-${o.id}`,
        kind: o.paymentStatus === 'PAID' ? 'PAYMENT' : 'ORDER',
        title: `Order ${o.orderNumber} • ₹${Math.round(o.totalAmountPaise / 100)}`,
        body: `${o.paymentMethod} (${o.paymentStatus}) • Status: ${o.status.replace('_', ' ')}`,
        tab: 'orders',
        createdAt: o.createdAt.toISOString(),
        unread: o.status === 'ORDER_PLACED',
      });
    }

    for (const q of recentQuotes) {
      items.push({
        id: `quote-${q.id}`,
        kind: 'QUOTE',
        title: `STL Quote ${q.quoteNumber} • ₹${Math.round(q.estimatedTotalPaise / 100)}`,
        body: `${q.fileName} (${q.status})`,
        tab: 'quotes',
        createdAt: q.createdAt.toISOString(),
        unread: q.status === 'SUBMITTED',
      });
    }

    for (const c of openChats) {
      items.push({
        id: `chat-${c.id}`,
        kind: 'CHAT',
        title: `Support Chat: ${c.customerName}`,
        body: c.subject,
        tab: 'analytics',
        createdAt: c.lastMessageAt.toISOString(),
        unread: c.unreadAdminCount > 0,
      });
    }

    for (const l of newLeads) {
      items.push({
        id: `lead-${l.id}`,
        kind: 'LEAD',
        title: `${l.type} from ${l.name}`,
        body: l.subject ?? 'New inquiry awaiting response',
        tab: 'feedback',
        createdAt: l.createdAt.toISOString(),
        unread: true,
      });
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      items: items.slice(0, 20),
      unreadCount: items.filter((i) => i.unread).length,
    };
  });

  app.post('/api/v1/admin/notifications/test', async (request) => {
    ensureAdminAccess(request);
    const gateway = buildNotificationGatewayFromEnv(env);
    await notifyStudioAdmins({
      prisma,
      title: 'Test Studio Notification',
      body: 'Multi-channel notification probe triggered from Printora Admin Settings.',
      type: 'SYSTEM_TEST',
      linkUrl: '/adminlim067',
      gateway,
    });
    return {
      dispatched: true,
      channels: {
        webPush: Boolean(env.VAPID_PUBLIC_KEY?.trim() && env.VAPID_PRIVATE_KEY?.trim()),
        email: isEmailGatewayConfigured(gateway.email),
        webhook: isAdminWebhookConfigured(gateway.email),
        sms: isSmsGatewayConfigured(gateway.sms),
      },
    };
  });

  app.get('/api/v1/admin/settings', async (request) => {
    ensureAdminAccess(request);
    const settings = await getOrCreateStoreSettings(prisma);
    const gateway = buildNotificationGatewayFromEnv(env);
    const razorpayCfg = {
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
      fallbackWebhookSecret: env.PAYMENT_WEBHOOK_SECRET,
    };
    return {
      settings: serializeStoreSettings(settings),
      integrations: {
        environment: env.NODE_ENV,
        requireAdminAuth: env.REQUIRE_ADMIN_AUTH,
        smsProvider: env.SMS_PROVIDER,
        smsConfigured: isSmsGatewayConfigured(gateway.sms),
        emailConfigured: isEmailGatewayConfigured(gateway.email),
        adminWebhookConfigured: isAdminWebhookConfigured(gateway.email),
        razorpayConfigured: isRazorpayConfigured(razorpayCfg),
        razorpayMode: getRazorpayMode(razorpayCfg),
        razorpayKeyId: isRazorpayConfigured(razorpayCfg) ? env.RAZORPAY_KEY_ID.trim() : null,
        fetchlayerConfigured: Boolean(env.FETCHLAYER_API_KEY?.trim()),
        sketchfabConfigured: Boolean(env.SKETCHFAB_API_TOKEN?.trim()),
        thingiverseConfigured: Boolean(env.THINGIVERSE_API_TOKEN?.trim()),
        webPushConfigured: Boolean(env.VAPID_PUBLIC_KEY?.trim() && env.VAPID_PRIVATE_KEY?.trim()),
        corsOrigin: env.CORS_ORIGIN,
      },
    };
  });

  app.patch('/api/v1/admin/settings', async (request) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        storeName: z.string().trim().min(2).max(120).optional(),
        supportEmail: z.string().trim().email().max(255).optional(),
        supportPhone: z.string().trim().min(5).max(40).optional(),
        announcementEnabled: z.boolean().optional(),
        announcementText: z.string().trim().max(300).optional(),
        dispatchPromiseText: z.string().trim().min(2).max(200).optional(),
        pricePerGramInr: z.coerce.number().min(1).max(200).optional(),
        freeShippingThresholdInr: z.coerce.number().int().min(0).max(100000).optional(),
        standardDeliveryFeeInr: z.coerce.number().int().min(0).max(5000).optional(),
        customQuoteBaseInr: z.coerce.number().int().min(0).max(50000).optional(),
        codEnabled: z.boolean().optional(),
        upiEnabled: z.boolean().optional(),
        cardEnabled: z.boolean().optional(),
        autoSyncEnabled: z.boolean().optional(),
        makerworldOnlyMode: z.boolean().optional(),
        defaultSyncLimit: z.coerce.number().int().min(4).max(2000).optional(),
        maintenanceMode: z.boolean().optional(),
        orderAlertEmail: z.string().trim().email().max(255).optional(),
        lowRatingAlertThreshold: z.coerce.number().int().min(1).max(5).optional(),
      })
      .parse(request.body);

    await getOrCreateStoreSettings(prisma);
    const updated = await prisma.storeSetting.update({
      where: { id: 'default' },
      data: {
        ...(body.storeName !== undefined ? { storeName: body.storeName } : {}),
        ...(body.supportEmail !== undefined ? { supportEmail: body.supportEmail } : {}),
        ...(body.supportPhone !== undefined ? { supportPhone: body.supportPhone } : {}),
        ...(body.announcementEnabled !== undefined
          ? { announcementEnabled: body.announcementEnabled }
          : {}),
        ...(body.announcementText !== undefined
          ? { announcementText: body.announcementText }
          : {}),
        ...(body.dispatchPromiseText !== undefined
          ? { dispatchPromiseText: body.dispatchPromiseText }
          : {}),
        ...(body.pricePerGramInr !== undefined
          ? { pricePerGramPaise: Math.round(body.pricePerGramInr * 100) }
          : {}),
        ...(body.freeShippingThresholdInr !== undefined
          ? { freeShippingThresholdPaise: body.freeShippingThresholdInr * 100 }
          : {}),
        ...(body.standardDeliveryFeeInr !== undefined
          ? { standardDeliveryFeePaise: body.standardDeliveryFeeInr * 100 }
          : {}),
        ...(body.customQuoteBaseInr !== undefined
          ? { customQuoteBasePaise: body.customQuoteBaseInr * 100 }
          : {}),
        ...(body.codEnabled !== undefined ? { codEnabled: body.codEnabled } : {}),
        ...(body.upiEnabled !== undefined ? { upiEnabled: body.upiEnabled } : {}),
        ...(body.cardEnabled !== undefined ? { cardEnabled: body.cardEnabled } : {}),
        ...(body.autoSyncEnabled !== undefined
          ? { autoSyncEnabled: body.autoSyncEnabled }
          : {}),
        ...(body.makerworldOnlyMode !== undefined
          ? { makerworldOnlyMode: body.makerworldOnlyMode }
          : {}),
        ...(body.defaultSyncLimit !== undefined
          ? { defaultSyncLimit: body.defaultSyncLimit }
          : {}),
        ...(body.maintenanceMode !== undefined
          ? { maintenanceMode: body.maintenanceMode }
          : {}),
        ...(body.orderAlertEmail !== undefined
          ? { orderAlertEmail: body.orderAlertEmail }
          : {}),
        ...(body.lowRatingAlertThreshold !== undefined
          ? { lowRatingAlertThreshold: body.lowRatingAlertThreshold }
          : {}),
      },
    });

    invalidateAllCatalogCaches();
    return {
      updated: true,
      settings: serializeStoreSettings(updated),
    };
  });

  // -------------------------------------------------------------------------
  // 7. COUPONS, PRODUCT Q&A, AND RETURN / REPLACEMENT REQUESTS
  // -------------------------------------------------------------------------
  app.get('/api/v1/admin/coupons', async (request) => {
    ensureAdminAccess(request);
    const items = await prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return {
      items: items.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        discountType: c.discountType,
        discountValue: c.discountValue,
        minOrderInr: Math.round(c.minOrderPaise / 100),
        maxDiscountInr: c.maxDiscountPaise ? Math.round(c.maxDiscountPaise / 100) : null,
        maxUses: c.maxUses,
        usedCount: c.usedCount,
        firstOrderOnly: c.firstOrderOnly,
        isActive: c.isActive,
        expiresAt: c.expiresAt?.toISOString() ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  });

  app.post('/api/v1/admin/coupons', async (request, reply) => {
    ensureAdminAccess(request);
    const body = z
      .object({
        code: z.string().trim().min(2).max(48),
        title: z.string().trim().min(2).max(160),
        discountType: z.enum(['PERCENT', 'FLAT']),
        discountValue: z.coerce.number().int().min(1).max(100_000),
        minOrderInr: z.coerce.number().int().min(0).max(500_000).default(0),
        maxDiscountInr: z.coerce.number().int().min(1).max(500_000).optional().nullable(),
        maxUses: z.coerce.number().int().min(1).max(1_000_000).optional().nullable(),
        firstOrderOnly: z.boolean().default(false),
        isActive: z.boolean().default(true),
        expiresAt: z.string().datetime().optional().nullable(),
      })
      .parse(request.body);

    const created = await prisma.coupon.create({
      data: {
        code: body.code.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
        title: body.title,
        discountType: body.discountType,
        discountValue:
          body.discountType === 'PERCENT'
            ? Math.min(90, body.discountValue)
            : body.discountValue,
        minOrderPaise: body.minOrderInr * 100,
        maxDiscountPaise: body.maxDiscountInr ? body.maxDiscountInr * 100 : null,
        maxUses: body.maxUses ?? null,
        firstOrderOnly: body.firstOrderOnly,
        isActive: body.isActive,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      },
    });
    return reply.status(201).send({ coupon: created });
  });

  app.patch('/api/v1/admin/coupons/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        isActive: z.boolean().optional(),
        title: z.string().trim().min(2).max(160).optional(),
        discountValue: z.coerce.number().int().min(1).max(100_000).optional(),
      })
      .parse(request.body);

    const updated = await prisma.coupon.update({
      where: { id },
      data: {
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.discountValue !== undefined ? { discountValue: body.discountValue } : {}),
      },
    });
    return { coupon: updated };
  });

  app.delete('/api/v1/admin/coupons/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    await prisma.coupon.delete({ where: { id } });
    return { deleted: true, id };
  });

  app.get('/api/v1/admin/questions', async (request) => {
    ensureAdminAccess(request);
    const items = await prisma.productQuestion.findMany({
      orderBy: [{ answer: 'asc' }, { createdAt: 'desc' }],
      take: 60,
      include: {
        product: { select: { name: true, slug: true } },
      },
    });
    return {
      items: items.map((q) => ({
        id: q.id,
        productId: q.productId,
        productName: q.product.name,
        productSlug: q.product.slug,
        askerName: q.askerName,
        question: q.question,
        answer: q.answer,
        answeredBy: q.answeredBy,
        answeredAt: q.answeredAt?.toISOString() ?? null,
        isPublished: q.isPublished,
        createdAt: q.createdAt.toISOString(),
      })),
    };
  });

  app.patch('/api/v1/admin/questions/:id/answer', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        answer: z.string().trim().min(2).max(1000),
        answeredBy: z.string().trim().max(120).default('Printora Studio'),
        isPublished: z.boolean().default(true),
      })
      .parse(request.body);

    const updated = await prisma.productQuestion.update({
      where: { id },
      data: {
        answer: body.answer,
        answeredBy: body.answeredBy,
        answeredAt: new Date(),
        isPublished: body.isPublished,
      },
      include: { product: { select: { name: true, slug: true } } },
    });

    invalidateAllCatalogCaches();

    if (updated.userId) {
      void dispatchUserNotification({
        prisma,
        userId: updated.userId,
        title: `Question Answered: ${updated.product.name}`,
        body: body.answer.slice(0, 160),
        type: 'PRODUCT_QA',
        linkUrl: `/product/${updated.product.slug}`,
        gateway: buildNotificationGatewayFromEnv(env),
        sendEmail: true,
      }).catch(() => {});
    }

    return { updated: true, id: updated.id, answer: updated.answer };
  });

  app.delete('/api/v1/admin/questions/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    await prisma.productQuestion.delete({ where: { id } });
    invalidateAllCatalogCaches();
    return { deleted: true, id };
  });

  app.get('/api/v1/admin/return-requests', async (request) => {
    ensureAdminAccess(request);
    const items = await prisma.orderReturnRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        user: { select: { fullName: true, phone: true, email: true } },
      },
    });
    return {
      items: items.map((r) => ({
        id: r.id,
        orderId: r.orderId,
        orderNumber: r.orderNumber,
        type: r.type,
        reason: r.reason,
        note: r.note,
        photoUrl: r.photoUrl,
        status: r.status,
        adminNote: r.adminNote,
        customerName: r.user.fullName,
        customerPhone: r.user.phone,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  });

  app.patch('/api/v1/admin/return-requests/:id', async (request) => {
    ensureAdminAccess(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const body = z
      .object({
        status: z.enum(['REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED']),
        adminNote: z.string().trim().max(500).optional(),
      })
      .parse(request.body);

    const updated = await prisma.orderReturnRequest.update({
      where: { id },
      data: {
        status: body.status,
        ...(body.adminNote !== undefined ? { adminNote: body.adminNote } : {}),
      },
    });

    void dispatchUserNotification({
      prisma,
      userId: updated.userId,
      title: `${updated.type} Request ${updated.status} (${updated.orderNumber})`,
      body: body.adminNote || `Your ${updated.type.toLowerCase()} request is now ${updated.status.toLowerCase()}.`,
      type: 'ORDER_UPDATE',
      linkUrl: '/account',
      gateway: buildNotificationGatewayFromEnv(env),
      sendSms: true,
      sendEmail: true,
    }).catch(() => {});

    return { updated: true, request: updated };
  });
}
