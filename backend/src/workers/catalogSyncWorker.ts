import { fileURLToPath } from 'node:url';
import type { PrismaClient } from '@prisma/client';
import { type ConnectionOptions, type Job, Queue, Worker } from 'bullmq';
import { type AppEnv, loadEnv } from '../config/env.js';
import { disconnectPrisma, getPrismaClient } from '../db/prisma.js';
import { createMakerWorldProvider } from '../integrations/makerworld/providerFactory.js';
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
}): Promise<RecurringSyncBatchResult> {
  const {
    prisma,
    provider,
    payload,
    defaultPolicy = 'renders_only',
    defaultAllowOwnerApprovedMedia = false,
    defaultAutoPublishAllImported = false,
  } = params;
  const queryResults: Record<string, SyncRunSummary> = {};
  const nextCursorsByQuery: Record<string, string | undefined> = {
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
        cursor: payload.cursorsByQuery?.[query],
        fetchDetails: true,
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
  provider: IMakerWorldProvider;
}): Worker<CatalogSyncJobPayload, RecurringSyncBatchResult> {
  const { env, prisma, provider } = params;

  return new Worker<CatalogSyncJobPayload, RecurringSyncBatchResult>(
    CATALOG_SYNC_QUEUE_NAME,
    async (job: Job<CatalogSyncJobPayload>) =>
      processCatalogSyncJob({
        prisma,
        provider,
        payload: job.data,
        defaultPolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
        defaultAllowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
        defaultAutoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
      }),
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
  const provider = createMakerWorldProvider(env);
  const queue = createCatalogSyncQueue(env.REDIS_URL);

  const scheduleState = await configureRecurringCatalogSync({
    queue,
    enabled: env.ENABLE_RECURRING_SYNC,
    cronExpression: env.MAKERWORLD_SYNC_CRON,
    jobData: {
      queries: ['desk organizer', 'voronoi lamp', 'planter'],
      licenses: env.MAKERWORLD_AUTO_PUBLISH_ALL ? undefined : ['CC0', 'BY', 'BY-SA'],
      limitPerQuery: 5,
      pagesPerQuery: 1,
      cacheImages: true,
      autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
      allowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
      autoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
    },
  });

  console.log('BullMQ catalog sync worker initialized:', JSON.stringify(scheduleState));

  const worker = startCatalogSyncWorker({ env, prisma, provider });

  const shutdown = async () => {
    await worker.close();
    await queue.close();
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
    return fileURLToPath(import.meta.url).toLowerCase() === entryArg.toLowerCase();
  } catch {
    return false;
  }
}
