import 'dotenv/config';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import type { IMakerWorldProvider, MakerWorldDesignMetadata } from '../src/integrations/makerworld/types.js';
import {
  configureRecurringCatalogSync,
  processCatalogSyncJob,
} from '../src/workers/catalogSyncWorker.js';

const WORKER_TEST_MODEL_IDS = ['test-worker-render-1'];

function createWorkerStubProvider(): IMakerWorldProvider {
  const model: MakerWorldDesignMetadata = {
    providerSource: 'fetchlayer',
    makerworldModelId: 'test-worker-render-1',
    makerworldUrl: 'https://makerworld.com/en/models/test-worker-render-1',
    title: 'Modular Pencil Holder',
    creatorName: 'WorkerDesigner',
    categories: ['Desk'],
    tags: ['pencil', 'organizer'],
    imageUrls: ['https://example.com/render.png', 'https://example.com/reallife.jpg'],
    imageCandidates: [
      {
        url: 'https://example.com/render.png',
        sourceScope: 'model_gallery',
        isRealLifePhoto: false,
      },
      {
        url: 'https://example.com/reallife.jpg',
        sourceScope: 'model_gallery',
        isRealLifePhoto: true,
      },
    ],
    licenseType: 'CC0',
    originalsCount: 0,
    hasContest: false,
    isExclusiveProgram: false,
    isPrintable: true,
    downloadsCount: 180,
    likesCount: 25,
    printsCount: 10,
    ratingAvg: 4.8,
    printProfiles: [],
    providerNotes: [],
    rawPayload: { workerTest: true },
  };

  return {
    providerName: 'fetchlayer',
    async searchModels() {
      return {
        items: [model],
        nextCursor: 'cursor-page-2',
        hasMore: false,
        providerNotes: [],
        creditsOrRequestsUsed: 1,
      };
    },
    async getModelById(id: string) {
      return {
        model: id === model.makerworldModelId ? model : null,
        creditsOrRequestsUsed: 1,
      };
    },
    async getCategories() {
      return [];
    },
  };
}

describe('BullMQ Recurring Sync Worker & Schedule Safeguard', () => {
  const prisma = getPrismaClient(process.env.DATABASE_URL);
  const createdSyncLogIds: string[] = [];

  afterAll(async () => {
    const mwRows = await prisma.makerWorldModel.findMany({
      where: { makerworldModelId: { in: WORKER_TEST_MODEL_IDS } },
      select: { id: true },
    });
    const mwIds = mwRows.map((m) => m.id);
    if (mwIds.length > 0) {
      await prisma.product.deleteMany({ where: { makerworldRefId: { in: mwIds } } });
      await prisma.makerWorldModel.deleteMany({ where: { id: { in: mwIds } } });
    }
    if (createdSyncLogIds.length > 0) {
      await prisma.catalogSyncLog.deleteMany({ where: { id: { in: createdSyncLogIds } } });
    }
    await disconnectPrisma();
  });

  it('keeps recurring schedule DISABLED when ENABLE_RECURRING_SYNC is false', async () => {
    const upsertJobScheduler = vi.fn().mockResolvedValue(undefined);
    const removeJobScheduler = vi.fn().mockResolvedValue(true);

    const disabledState = await configureRecurringCatalogSync({
      queue: { upsertJobScheduler, removeJobScheduler },
      enabled: false,
      cronExpression: '0 */6 * * *',
      jobData: { queries: ['lamp'] },
    });

    expect(disabledState.status).toBe('DISABLED');
    expect(disabledState.scheduled).toBe(false);
    expect(removeJobScheduler).toHaveBeenCalledTimes(1);
    expect(upsertJobScheduler).not.toHaveBeenCalled();

    const enabledState = await configureRecurringCatalogSync({
      queue: { upsertJobScheduler, removeJobScheduler },
      enabled: true,
      cronExpression: '0 */6 * * *',
      jobData: { queries: ['lamp'] },
    });

    expect(enabledState.status).toBe('ENABLED');
    expect(enabledState.scheduled).toBe(true);
    expect(upsertJobScheduler).toHaveBeenCalledTimes(1);
  });

  it('processes paginated multi-query jobs, deduplicates, filters renders_only, and tracks cursors', async () => {
    const provider = createWorkerStubProvider();

    const run1 = await processCatalogSyncJob({
      prisma,
      provider,
      payload: {
        queries: ['pencil holder'],
        limitPerQuery: 3,
        pagesPerQuery: 1,
        autoImagePolicy: 'renders_only',
      },
    });
    createdSyncLogIds.push(run1.queryResults['pencil holder'].syncLogId);

    expect(run1.totals.modelsFetched).toBe(1);
    expect(run1.totals.modelsCommerciallyVerified).toBe(1);
    expect(run1.totals.modelsHeldImageRights).toBe(1);
    expect(run1.totals.imagesVerifiedAndCached).toBe(0);
    expect(run1.totals.modelsPublished).toBe(0);
    expect(run1.nextCursorsByQuery['pencil holder']).toBe('cursor-page-2');

    // Only the isRealLifePhoto=false render candidate URL should be recorded, still in PENDING_REVIEW
    const savedProduct = await prisma.product.findFirstOrThrow({
      where: { makerworldRef: { makerworldModelId: 'test-worker-render-1' } },
      include: { images: true },
    });
    expect(savedProduct.images).toHaveLength(1);
    expect(savedProduct.images[0].sourceUrl).toBe('https://example.com/render.png');
    expect(savedProduct.images[0].rightsStatus).toBe('PENDING_REVIEW');

    // Rerun tests incremental deduplication
    const run2 = await processCatalogSyncJob({
      prisma,
      provider,
      payload: {
        queries: ['pencil holder'],
        cursorsByQuery: run1.nextCursorsByQuery,
        limitPerQuery: 3,
        pagesPerQuery: 1,
        autoImagePolicy: 'renders_only',
      },
    });
    createdSyncLogIds.push(run2.queryResults['pencil holder'].syncLogId);
    expect(run2.totals.modelsCreated).toBe(0);
    expect(run2.totals.modelsUpdated).toBe(1);
  });

  it('rotates one query per tick in 1-minute 5-design drip mode', async () => {
    const searchCalls: string[] = [];
    const multiQueryProvider: IMakerWorldProvider = {
      ...createWorkerStubProvider(),
      async searchModels(params) {
        searchCalls.push(params.query);
        return {
          items: [],
          nextCursor: `cursor-${params.query}-5`,
          hasMore: true,
          providerNotes: [],
          creditsOrRequestsUsed: 1,
        };
      },
    };

    const runTick1 = await processCatalogSyncJob({
      prisma,
      provider: multiQueryProvider,
      payload: {
        queries: ['lamp', 'figurine', 'keychain'],
        limitPerQuery: 5,
        rotateSingleQueryPerRun: true,
        queryIndex: 1,
      },
    });
    expect(new Set(searchCalls)).toEqual(new Set(['figurine']));
    expect(searchCalls.length).toBeLessThanOrEqual(3);
    expect(runTick1.nextCursorsByQuery['figurine']).toBe('cursor-figurine-5');
  });
});
