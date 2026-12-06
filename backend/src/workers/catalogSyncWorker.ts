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
  const parsed = new URL(redisUrl);
  return {
    host: parsed.hostname || '127.0.0.1',
    port: parsed.port ? Number(parsed.port) : 6379,
    password: parsed.password || undefined,
    username: parsed.username || undefined,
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

  for (const query of payload.queries) {
    try {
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
          limit: payload.limitPerQuery ?? 5,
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
}): Worker<CatalogSyncJobPayload, RecurringSyncBatchResult> {
  const { env, prisma, cursorStore } = params;
  const activeProviders =
    params.providers && params.providers.length > 0
      ? params.providers
      : params.provider
      ? [params.provider]
      : createCatalogProviders(env);

  return new Worker<CatalogSyncJobPayload, RecurringSyncBatchResult>(
    CATALOG_SYNC_QUEUE_NAME,
    async (job: Job<CatalogSyncJobPayload>) => {
      let lastResult!: RecurringSyncBatchResult;
      for (const activeProvider of activeProviders) {
        lastResult = await processCatalogSyncJob({
          prisma,
          provider: activeProvider,
          payload: job.data,
          defaultPolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
          defaultAllowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
          defaultAutoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
          defaultFetchDetails: env.SYNC_FETCH_DETAILS,
          cursorStore,
        });
      }
      return lastResult;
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

async function runCliWorker() {
  const env = loadEnv();
  const prisma = getPrismaClient(env.DATABASE_URL);
  const providers = createCatalogProviders(env);
  const queue = createCatalogSyncQueue(env.REDIS_URL);
  const redis = createRedisClient(env.REDIS_URL);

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

  const scheduleState = await configureRecurringCatalogSync({
    queue,
    enabled: env.ENABLE_RECURRING_SYNC,
    cronExpression: env.MAKERWORLD_SYNC_CRON,
    jobData: {
      queries: [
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
      limitPerQuery: 24,
      pagesPerQuery: 1,
      fetchDetails: env.SYNC_FETCH_DETAILS,
      cacheImages: true,
      autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
      allowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
      autoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
    },
  });

  console.log(
    'BullMQ catalog sync worker initialized:',
    JSON.stringify({ ...scheduleState, providers: providers.map((p) => p.providerName) })
  );

  const worker = startCatalogSyncWorker({ env, prisma, providers, cursorStore });

  const shutdown = async () => {
    await worker.close();
    await queue.close();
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
