import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import { type ConnectionOptions, type Job, Queue, Worker } from 'bullmq';
import { type AppEnv, loadEnv } from '../config/env.js';
import { disconnectPrisma, getPrismaClient } from '../db/prisma.js';
import { createRedisClient } from '../db/redis.js';
import { createCatalogProviders } from '../integrations/makerworld/providerFactory.js';
import type { IMakerWorldProvider } from '../integrations/makerworld/types.js';
import { runMakerWorldSync, type SyncRunSummary } from '../services/catalogSyncService.js';
import type { AutoImagePolicy } from '../services/licenseVerifier.js';

export const CATALOG_SYNC_QUEUE_NAME = 'makerworld-catalog-sync';
export const RECURRING_SYNC_SCHEDULER_ID = 'makerworld-recurring-sync';

export interface CatalogSyncJobPayload {
  queries: string[];
  licenses?: string[];
  limitPerQuery?: number;
  pagesPerQuery?: number;
  cursorsByQuery?: Record<string, string | undefined>;
  rotateSingleQueryPerRun?: boolean;
  queryIndex?: number;
  fetchDetails?: boolean;
  cacheImages?: boolean;
  autoImagePolicy?: AutoImagePolicy;
  allowOwnerApprovedMedia?: boolean;
  autoPublishAllImported?: boolean;
}

export interface RecurringSyncBatchResult {
  executedAt: string;
  queryResults: Record<string, SyncRunSummary>;
  nextCursorsByQuery: Record<string, string | undefined>;
  totals: {
    modelsFetched: number;
    modelsCommerciallyVerified: number;
    modelsRejectedLicense: number;
    modelsHeldCommercialReview: number;
    modelsHeldImageRights: number;
    imagesVerifiedAndCached: number;
    modelsCreated: number;
    modelsUpdated: number;
    modelsPublished: number;
    creditsOrRequestsUsed: number;
  };
}

export function buildBullMqConnectionOptions(redisUrl: string): ConnectionOptions {
  const parsed = new URL((redisUrl || '').trim() || 'redis://127.0.0.1:6379');
  return {
    host: parsed.hostname || '127.0.0.1',
    port: parsed.port ? Number(parsed.port) : 6379,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    ...(parsed.protocol === 'rediss:' ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
  };
}

export function createCatalogSyncQueue(redisUrl: string): Queue<CatalogSyncJobPayload> {
  return new Queue<CatalogSyncJobPayload>(CATALOG_SYNC_QUEUE_NAME, {
    connection: buildBullMqConnectionOptions(redisUrl),
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5_000,
      },
      removeOnComplete: 25,
      removeOnFail: 25,
    },
  });
}

/**
 * Registers or disables the BullMQ recurring catalog sync job scheduler.
 * Keeps scheduled recurring execution explicitly DISABLED unless ENABLE_RECURRING_SYNC=true.
 */
export async function configureRecurringCatalogSync(params: {
  queue: Pick<Queue<CatalogSyncJobPayload>, 'upsertJobScheduler' | 'removeJobScheduler'>;
  enabled: boolean;
  cronExpression: string;
  jobData: CatalogSyncJobPayload;
}): Promise<{ scheduled: boolean; schedulerId: string; status: 'ENABLED' | 'DISABLED' }> {
  if (!params.enabled) {
    await params.queue.removeJobScheduler(RECURRING_SYNC_SCHEDULER_ID).catch(() => {});
    return {
      scheduled: false,
      schedulerId: RECURRING_SYNC_SCHEDULER_ID,
      status: 'DISABLED',
    };
  }

  await params.queue.upsertJobScheduler(
    RECURRING_SYNC_SCHEDULER_ID,
    { pattern: params.cronExpression },
    {
      name: 'recurring-makerworld-sync',
      data: params.jobData,
    }
  );

  return {
    scheduled: true,
    schedulerId: RECURRING_SYNC_SCHEDULER_ID,
    status: 'ENABLED',
  };
}

/**
 * Processes a MakerWorld sync job with pagination, deduplication, incremental updates,
 * commercial license revalidation, and image-rights policy enforcement.
 */
export async function processCatalogSyncJob(params: {
  prisma: PrismaClient;
  provider: IMakerWorldProvider;
  payload: CatalogSyncJobPayload;
  defaultPolicy?: AutoImagePolicy;
  defaultAllowOwnerApprovedMedia?: boolean;
  defaultAutoPublishAllImported?: boolean;
  defaultFetchDetails?: boolean;
  cursorStore?: {
    getAll: (providerName: string) => Promise<Record<string, string | undefined>>;
    saveAll: (providerName: string, cursors: Record<string, string | undefined>) => Promise<void>;
  };
}): Promise<RecurringSyncBatchResult> {
  const {
    prisma,
    provider,
    payload,
    defaultPolicy = 'renders_only',
    defaultAllowOwnerApprovedMedia = false,
    defaultAutoPublishAllImported = false,
    defaultFetchDetails = true,
    cursorStore,
  } = params;
  const queryResults: Record<string, SyncRunSummary> = {};
  const persistedCursors = cursorStore ? await cursorStore.getAll(provider.providerName) : {};
  const nextCursorsByQuery: Record<string, string | undefined> = {
    ...persistedCursors,
    ...(payload.cursorsByQuery ?? {}),
  };

  const totals = {
    modelsFetched: 0,
    modelsCommerciallyVerified: 0,
    modelsRejectedLicense: 0,
    modelsHeldCommercialReview: 0,
    modelsHeldImageRights: 0,
    imagesVerifiedAndCached: 0,
    modelsCreated: 0,
    modelsUpdated: 0,
    modelsPublished: 0,
    creditsOrRequestsUsed: 0,
  };

  const selectedQueries =
    payload.rotateSingleQueryPerRun && payload.queries.length > 0
      ? [payload.queries[(payload.queryIndex ?? 0) % payload.queries.length]]
      : payload.queries;

  for (const query of selectedQueries) {
    try {
      const limit = payload.limitPerQuery ?? 5;
      const maxProbePasses = payload.rotateSingleQueryPerRun ? 3 : 1;
      for (let pass = 0; pass < maxProbePasses; pass++) {
        const summary = await runMakerWorldSync({
          prisma,
          provider,
          options: {
            query,
            licenses:
              payload.licenses ??
              (payload.autoPublishAllImported ?? defaultAutoPublishAllImported
                ? undefined
                : ['CC0', 'BY', 'BY-SA']),
            limit,
            pages: payload.pagesPerQuery ?? 1,
            cursor: nextCursorsByQuery[query],
            fetchDetails: payload.fetchDetails ?? defaultFetchDetails,
            cacheImages: payload.cacheImages ?? true,
            autoImagePolicy: payload.autoImagePolicy ?? defaultPolicy,
            allowOwnerApprovedMedia:
              payload.allowOwnerApprovedMedia ?? defaultAllowOwnerApprovedMedia,
            autoPublishAllImported:
              payload.autoPublishAllImported ?? defaultAutoPublishAllImported,
          },
        });

        queryResults[query] = summary;
        nextCursorsByQuery[query] = summary.nextCursor;

        totals.modelsFetched += summary.modelsFetched;
        totals.modelsCommerciallyVerified += summary.modelsCommerciallyVerified;
        totals.modelsRejectedLicense += summary.modelsRejectedLicense;
        totals.modelsHeldCommercialReview += summary.modelsHeldCommercialReview;
        totals.modelsHeldImageRights += summary.modelsHeldImageRights;
        totals.imagesVerifiedAndCached += summary.imagesVerifiedAndCached;
        totals.modelsCreated += summary.modelsCreated;
        totals.modelsUpdated += summary.modelsUpdated;
        totals.modelsPublished += summary.modelsPublished;
        totals.creditsOrRequestsUsed += summary.creditsOrRequestsUsed;

        // If this 1-minute drip page already imported new designs or has no further cursor, stop
        if (summary.modelsCreated > 0 || !summary.nextCursor) {
          break;
        }
      }
    } catch (err) {
      const statusCode =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 0;
      // Stop cycling this provider cleanly if quota or rate-limit is hit
      if (statusCode === 402 || statusCode === 429) {
        break;
      }
      throw err;
    }
  }

  if (cursorStore) {
    await cursorStore.saveAll(provider.providerName, nextCursorsByQuery);
  }

  return {
    executedAt: new Date().toISOString(),
    queryResults,
    nextCursorsByQuery,
    totals,
  };
}

export function startCatalogSyncWorker(params: {
  env: AppEnv;
  prisma: PrismaClient;
  provider?: IMakerWorldProvider;
  providers?: IMakerWorldProvider[];
  cursorStore?: {
    getAll: (providerName: string) => Promise<Record<string, string | undefined>>;
    saveAll: (providerName: string, cursors: Record<string, string | undefined>) => Promise<void>;
  };
  rotationStore?: {
    nextIndex: () => Promise<number>;
  };
}): Worker<CatalogSyncJobPayload, RecurringSyncBatchResult> {
  const { env, prisma, cursorStore, rotationStore } = params;
  const activeProviders =
    params.providers && params.providers.length > 0
      ? params.providers
      : params.provider
      ? [params.provider]
      : createCatalogProviders(env);

  return new Worker<CatalogSyncJobPayload, RecurringSyncBatchResult>(
    CATALOG_SYNC_QUEUE_NAME,
    async (job: Job<CatalogSyncJobPayload>) => {
      const tickIndex = rotationStore ? await rotationStore.nextIndex() : 0;
      let lastResult: RecurringSyncBatchResult | null = null;

      for (const activeProvider of activeProviders) {
        try {
          const result = await processCatalogSyncJob({
            prisma,
            provider: activeProvider,
            payload: {
              ...job.data,
              queryIndex: job.data.queryIndex ?? tickIndex,
            },
            defaultPolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
            defaultAllowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
            defaultAutoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
            defaultFetchDetails: env.SYNC_FETCH_DETAILS,
            cursorStore,
          });
          lastResult = result;
          // In single-query 1-minute drip mode, stop once one provider supplies a batch of new/updated designs
          if (job.data.rotateSingleQueryPerRun && result.totals.modelsCreated > 0) {
            console.log(
              `[DripSync] tick=${tickIndex} provider=${activeProvider.providerName} created=${result.totals.modelsCreated} published=${result.totals.modelsPublished}`
            );
            return result;
          }
        } catch (err) {
          console.warn(
            `[DripSync] provider=${activeProvider.providerName} skipped on tick=${tickIndex}:`,
            err instanceof Error ? err.message : err
          );
        }
      }

      return (
        lastResult ?? {
          executedAt: new Date().toISOString(),
          queryResults: {},
          nextCursorsByQuery: {},
          totals: {
            modelsFetched: 0,
            modelsCommerciallyVerified: 0,
            modelsRejectedLicense: 0,
            modelsHeldCommercialReview: 0,
            modelsHeldImageRights: 0,
            imagesVerifiedAndCached: 0,
            modelsCreated: 0,
            modelsUpdated: 0,
            modelsPublished: 0,
            creditsOrRequestsUsed: 0,
          },
        }
      );
    },
    {
      connection: buildBullMqConnectionOptions(env.REDIS_URL),
      concurrency: 1,
      limiter: {
        max: 2,
        duration: 10_000,
      },
    }
  );
}

export async function bootEmbeddedCatalogSyncWorker(params: {
  env: AppEnv;
  prisma: PrismaClient;
  redis: ReturnType<typeof createRedisClient>;
}): Promise<{ close: () => Promise<void> }> {
  const { env, prisma, redis } = params;
  const providers = createCatalogProviders(env);
  const queue = createCatalogSyncQueue(env.REDIS_URL);

  const cursorStore = {
    async getAll(providerName: string) {
      try {
        if (redis.status === 'wait') await redis.connect();
        const raw = await redis.get(`pz:sync:cursors:${providerName}`);
        return raw ? (JSON.parse(raw) as Record<string, string | undefined>) : {};
      } catch {
        return {};
      }
    },
    async saveAll(providerName: string, cursors: Record<string, string | undefined>) {
      try {
        if (redis.status === 'wait') await redis.connect();
        await redis.set(`pz:sync:cursors:${providerName}`, JSON.stringify(cursors));
      } catch {
        // Ignore non-fatal Redis cursor write errors
      }
    },
  };

  let memoryTick = 0;
  const rotationStore = {
    async nextIndex() {
      try {
        if (redis.status === 'wait') await redis.connect();
        const val = await redis.incr('pz:sync:rotationIndex');
        return Math.max(0, val - 1);
      } catch {
        return memoryTick++;
      }
    },
  };

  const scheduleState = await configureRecurringCatalogSync({
    queue,
    enabled: env.ENABLE_RECURRING_SYNC,
    cronExpression: env.MAKERWORLD_SYNC_CRON,
    jobData: {
      queries: [
        'action figure',
        'articulated action figure',
        'anime figure',
        'death note',
        'black clover',
        'naruto',
        'one piece',
        'dragon ball',
        'jujutsu kaisen',
        'demon slayer',
        'chainsaw man',
        'mecha robot figure',
        'figurine',
        'lamp',
        'desk organizer',
        'planter vase',
        'keychain',
        'miniature',
        'toy fidget',
        'animal sculpture',
        'lithophane portrait',
        'couple heart gift',
        'personalized custom nameplate',
        'architectural home decor',
      ],
      licenses: env.MAKERWORLD_AUTO_PUBLISH_ALL ? undefined : ['CC0', 'BY', 'BY-SA'],
      limitPerQuery: env.SYNC_BATCH_SIZE,
      pagesPerQuery: 1,
      rotateSingleQueryPerRun: true,
      fetchDetails: env.SYNC_FETCH_DETAILS,
      cacheImages: true,
      autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
      allowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
      autoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
    },
  });

  console.log(
    'BullMQ catalog sync worker initialized:',
    JSON.stringify({
      ...scheduleState,
      cron: env.MAKERWORLD_SYNC_CRON,
      batchSize: env.SYNC_BATCH_SIZE,
      providers: providers.map((p) => p.providerName),
    })
  );

  const worker = startCatalogSyncWorker({
    env,
    prisma,
    providers,
    cursorStore,
    rotationStore,
  });

  return {
    async close() {
      await worker.close();
      await queue.close();
    },
  };
}

async function runCliWorker() {
  const env = loadEnv();
  const prisma = getPrismaClient(env.DATABASE_URL);
  const redis = createRedisClient(env.REDIS_URL);
  const handle = await bootEmbeddedCatalogSyncWorker({ env, prisma, redis });

  const shutdown = async () => {
    await handle.close();
    redis.disconnect();
    await disconnectPrisma();
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

if (process.argv[1] && pathResolveMatches(process.argv[1])) {
  runCliWorker().catch((err) => {
    console.error('Worker startup failed:', err);
    process.exitCode = 1;
  });
}

function pathResolveMatches(entryArg: string): boolean {
  try {
    return fileURLToPath(import.meta.url).toLowerCase() === path.resolve(entryArg).toLowerCase();
  } catch {
    return false;
  }
}
