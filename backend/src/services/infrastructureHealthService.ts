import fs from 'node:fs/promises';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { AppEnv } from '../config/env.js';
import {
  getFirestoreClient,
  isFirestoreEnabledForEnv,
} from '../db/firestore.js';
import { getImageStorageDir } from './imageCacheService.js';
import {
  type FailoverStatusSnapshot,
  getFailoverStatusSnapshot,
  OVERFLOW_COLLECTIONS,
} from './storageOverflowService.js';

export type QuotaHealthStatus = 'ok' | 'warning' | 'critical';

export interface InfrastructureWarning {
  id: string;
  platform: 'neon' | 'firestore' | 'vercel' | 'github' | 'storage' | 'sync' | 'runtime';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  actionHint: string;
  usedPercent?: number;
}

export interface PostgresTableStat {
  tableName: string;
  totalMb: number;
  liveRows: number;
  deadRows: number;
}

export interface NeonQuotaTelemetry {
  planLabel: string;
  usedMb: number;
  limitMb: number;
  remainingMb: number;
  usedPercent: number;
  status: QuotaHealthStatus;
  databaseBytes: number;
  totalDeadTuples: number;
  topTables: PostgresTableStat[];
  neonConsoleSynced: boolean;
  syntheticStorageMb: number | null;
  historyMb: number | null;
  computeHoursUsed: number | null;
  networkTransferMb: number | null;
  note: string;
}

export interface FileStorageTelemetry {
  mode: 'vercel-ephemeral-tmp' | 'local-disk';
  directory: string;
  cachedFileCount: number;
  imageCacheMb: number;
  limitMb: number;
  remainingMb: number;
  usedPercent: number;
  status: QuotaHealthStatus;
  hostDiskFreeGb: number | null;
  hostDiskTotalGb: number | null;
  hostDiskUsedPercent: number | null;
}

export interface VercelPlatformTelemetry {
  runningOnVercel: boolean;
  region: string;
  commitSha: string | null;
  maxDurationSeconds: number;
  payloadLimitMb: number;
  monthlyTransferLimitGb: number;
  tmpUsedMb: number;
  tmpLimitMb: number;
  tmpRemainingMb: number;
  tmpUsedPercent: number;
  status: QuotaHealthStatus;
  liveDeploymentState: string | null;
  liveDeploymentUrl: string | null;
  apiSynced: boolean;
  note: string;
}

export interface GitHubRepoTelemetry {
  repo: string;
  usedMb: number;
  limitMb: number;
  remainingMb: number;
  usedPercent: number;
  status: QuotaHealthStatus;
  visibility: 'public' | 'private' | 'unknown';
  defaultBranch: string;
  lastPushedAt: string | null;
  reachable: boolean;
  note: string;
}

export interface FirestoreQuotaTelemetry {
  configured: boolean;
  reachable: boolean;
  projectId: string | null;
  planLabel: string;
  usedMb: number;
  usedKb: number;
  limitMb: number;
  remainingMb: number;
  usedPercent: number;
  status: QuotaHealthStatus;
  chatThreadsCount: number;
  chatMessagesCount: number;
  reviewsCount: number;
  totalDocuments: number;
  oversizedDocsCount: number;
  dailyFreeReads: number;
  dailyFreeWrites: number;
  note: string;
}

export interface InfrastructureTelemetry {
  neon: NeonQuotaTelemetry;
  firestore: FirestoreQuotaTelemetry;
  fileStorage: FileStorageTelemetry;
  vercel: VercelPlatformTelemetry;
  github: GitHubRepoTelemetry;
  failover: FailoverStatusSnapshot;
  warnings: InfrastructureWarning[];
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const remoteCache = new Map<string, { fetchedAt: number; data: unknown }>();
const criticalAlertCooldown = new Map<string, number>();

function toMb(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

function toGb(bytes: number): number {
  return Number((bytes / (1024 * 1024 * 1024)).toFixed(2));
}

function classifyPercent(usedPercent: number): QuotaHealthStatus {
  if (usedPercent >= 85) return 'critical';
  if (usedPercent >= 70) return 'warning';
  return 'ok';
}

async function fetchJsonCached<T>(
  cacheKey: string,
  url: string,
  headers: Record<string, string>,
  forceRefresh = false
): Promise<T | null> {
  const cached = remoteCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data as T;
  }
  try {
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(2_500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as T;
    remoteCache.set(cacheKey, { fetchedAt: Date.now(), data: json });
    return json;
  } catch {
    return null;
  }
}

async function inspectImageDirectory(dir: string): Promise<{
  fileCount: number;
  totalBytes: number;
  hostDiskFreeGb: number | null;
  hostDiskTotalGb: number | null;
  hostDiskUsedPercent: number | null;
}> {
  let fileCount = 0;
  let totalBytes = 0;

  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      fileCount++;
      try {
        const st = await fs.stat(path.join(dir, entry.name));
        totalBytes += st.size;
      } catch {
        // ignore vanished file
      }
    }
  } catch {
    // storage directory may not exist yet on serverless cold start
  }

  let hostDiskFreeGb: number | null = null;
  let hostDiskTotalGb: number | null = null;
  let hostDiskUsedPercent: number | null = null;

  try {
    const statfsTarget = await fs
      .stat(dir)
      .then(() => dir)
      .catch(() => process.cwd());
    const stats = await fs.statfs(statfsTarget);
    const totalBytesDisk = Number(stats.blocks) * Number(stats.bsize);
    const availBytesDisk = Number(stats.bavail) * Number(stats.bsize);
    if (Number.isFinite(totalBytesDisk) && totalBytesDisk > 0) {
      hostDiskTotalGb = toGb(totalBytesDisk);
      hostDiskFreeGb = toGb(availBytesDisk);
      hostDiskUsedPercent = Number(
        (((totalBytesDisk - availBytesDisk) / totalBytesDisk) * 100).toFixed(1)
      );
    }
  } catch {
    // statfs unavailable
  }

  return {
    fileCount,
    totalBytes,
    hostDiskFreeGb,
    hostDiskTotalGb,
    hostDiskUsedPercent,
  };
}

async function queryPostgresStorageStats(prisma: PrismaClient): Promise<{
  dbBytes: number;
  topTables: PostgresTableStat[];
  totalDeadTuples: number;
}> {
  if (typeof prisma.$queryRawUnsafe !== 'function') {
    return { dbBytes: 0, topTables: [], totalDeadTuples: 0 };
  }
  try {
    const [dbRows, tableRows] = await Promise.all([
      prisma.$queryRawUnsafe<Array<{ db_bytes: bigint | number | string }>>(
        'SELECT pg_database_size(current_database())::bigint AS db_bytes'
      ),
      prisma.$queryRawUnsafe<
        Array<{
          table_name: string;
          total_bytes: bigint | number | string;
          live_rows: bigint | number | string;
          dead_rows: bigint | number | string;
        }>
      >(
        'SELECT relname AS table_name, pg_total_relation_size(relid)::bigint AS total_bytes, n_live_tup::bigint AS live_rows, n_dead_tup::bigint AS dead_rows FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC LIMIT 8'
      ),
    ]);

    const dbBytes = Number(dbRows?.[0]?.db_bytes ?? 0);
    const topTables: PostgresTableStat[] = (tableRows ?? []).map((row) => ({
      tableName: String(row.table_name),
      totalMb: toMb(Number(row.total_bytes ?? 0)),
      liveRows: Number(row.live_rows ?? 0),
      deadRows: Number(row.dead_rows ?? 0),
    }));
    const totalDeadTuples = topTables.reduce((sum, t) => sum + t.deadRows, 0);

    return { dbBytes, topTables, totalDeadTuples };
  } catch {
    return { dbBytes: 0, topTables: [], totalDeadTuples: 0 };
  }
}

interface FirestoreStorageSnapshot {
  reachable: boolean;
  projectId: string | null;
  chatThreadsCount: number;
  chatMessagesCount: number;
  reviewsCount: number;
  measuredBytes: number;
  oversizedDocsCount: number;
}

function readConfiguredFirebaseProjectId(env: AppEnv): string | null {
  const rawJson = (env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as { project_id?: string; projectId?: string };
      const pid = (parsed.project_id ?? parsed.projectId ?? '').trim();
      if (pid) return pid;
    } catch {
      // ignore parse error
    }
  }
  const direct = (env.FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
  return direct || null;
}

async function measureFirestoreStorage(
  env: AppEnv,
  forceRefresh = false
): Promise<FirestoreStorageSnapshot> {
  const projectId = readConfiguredFirebaseProjectId(env);
  if (env.NODE_ENV === 'test' || !isFirestoreEnabledForEnv(env)) {
    return {
      reachable: false,
      projectId,
      chatThreadsCount: 0,
      chatMessagesCount: 0,
      reviewsCount: 0,
      measuredBytes: 0,
      oversizedDocsCount: 0,
    };
  }

  const cacheKey = `firestore-storage:${projectId ?? 'default'}`;
  const cached = remoteCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data as FirestoreStorageSnapshot;
  }

  try {
    const db = getFirestoreClient();
    const [chatSnap, reviewSnap] = await Promise.all([
      db.collection('support_chats').get(),
      db.collection('product_reviews').get(),
    ]);

    let measuredBytes = 0;
    let chatMessagesCount = 0;
    let oversizedDocsCount = 0;

    for (const doc of chatSnap.docs) {
      const data = doc.data() as { messages?: unknown[] };
      if (Array.isArray(data.messages)) {
        chatMessagesCount += data.messages.length;
      }
      const docBytes = Buffer.byteLength(JSON.stringify(data), 'utf8') + 128;
      measuredBytes += docBytes;
      if (docBytes >= 700 * 1024) oversizedDocsCount++;
    }

    for (const doc of reviewSnap.docs) {
      const data = doc.data();
      const docBytes = Buffer.byteLength(JSON.stringify(data), 'utf8') + 128;
      measuredBytes += docBytes;
      if (docBytes >= 700 * 1024) oversizedDocsCount++;
    }

    // Measure overflow collections via count() + 50-doc sample to preserve Spark read quota
    const overflowCols = Object.values(OVERFLOW_COLLECTIONS);
    const overflowResults = await Promise.all(
      overflowCols.map(async (colName) => {
        const colRef = db.collection(colName);
        const [cntSnap, sampleSnap] = await Promise.all([
          colRef.count().get(),
          colRef.limit(50).get(),
        ]);
        const count = cntSnap.data().count;
        if (count === 0 || sampleSnap.empty) return 0;
        let sampleBytes = 0;
        for (const d of sampleSnap.docs) {
          const b = Buffer.byteLength(JSON.stringify(d.data()), 'utf8') + 128;
          sampleBytes += b;
          if (b >= 700 * 1024) oversizedDocsCount++;
        }
        return Math.round((sampleBytes / sampleSnap.size) * count);
      })
    );
    measuredBytes += overflowResults.reduce((sum, b) => sum + b, 0);

    const snapshot: FirestoreStorageSnapshot = {
      reachable: true,
      projectId,
      chatThreadsCount: chatSnap.size,
      chatMessagesCount,
      reviewsCount: reviewSnap.size,
      measuredBytes,
      oversizedDocsCount,
    };
    remoteCache.set(cacheKey, { fetchedAt: Date.now(), data: snapshot });
    return snapshot;
  } catch {
    return {
      reachable: false,
      projectId,
      chatThreadsCount: 0,
      chatMessagesCount: 0,
      reviewsCount: 0,
      measuredBytes: 0,
      oversizedDocsCount: 0,
    };
  }
}

export function shouldSendCriticalAlert(warningId: string, nowMs = Date.now()): boolean {
  const prev = criticalAlertCooldown.get(warningId);
  if (prev && nowMs - prev < 6 * 60 * 60 * 1000) {
    return false;
  }
  criticalAlertCooldown.set(warningId, nowMs);
  return true;
}

export async function collectInfrastructureTelemetry(params: {
  prisma: PrismaClient;
  env: AppEnv;
  archivedProducts: number;
  failedImages: number;
  failedSync24h: number;
  memoryHeapUsedMb: number;
  memoryHeapTotalMb: number;
  forceRefresh?: boolean;
}): Promise<InfrastructureTelemetry> {
  const {
    prisma,
    env,
    archivedProducts,
    failedImages,
    failedSync24h,
    memoryHeapUsedMb,
    memoryHeapTotalMb,
    forceRefresh = false,
  } = params;

  const isTest = env.NODE_ENV === 'test';
  const storageDir = getImageStorageDir();
  const runningOnVercel = Boolean(process.env.VERCEL);

  const neonApiConfigured = Boolean(env.NEON_API_KEY?.trim() && env.NEON_PROJECT_ID?.trim());
  const vercelApiConfigured = Boolean(env.VERCEL_TOKEN?.trim() && env.VERCEL_PROJECT_ID?.trim());
  const repoSlug = (env.GITHUB_REPO || 'simran611/Print_zilla').trim();

  const [pgStats, dirStats, fsStats, neonApiData, githubApiData, vercelApiData] = await Promise.all([
    queryPostgresStorageStats(prisma),
    inspectImageDirectory(storageDir),
    measureFirestoreStorage(env, forceRefresh),
    !isTest && neonApiConfigured
      ? fetchJsonCached<{
          project?: {
            synthetic_storage_size?: number;
            compute_time_seconds?: number;
            data_storage_bytes_hour?: number;
            written_data_bytes?: number;
            data_transfer_bytes?: number;
          };
        }>(
          `neon:${env.NEON_PROJECT_ID}`,
          `https://console.neon.tech/api/v2/projects/${encodeURIComponent(env.NEON_PROJECT_ID)}`,
          {
            Authorization: `Bearer ${env.NEON_API_KEY.trim()}`,
            Accept: 'application/json',
          },
          forceRefresh
        )
      : Promise.resolve(null),
    !isTest && repoSlug
      ? fetchJsonCached<{
          full_name?: string;
          size?: number;
          private?: boolean;
          default_branch?: string;
          pushed_at?: string;
        }>(
          `github:${repoSlug}`,
          `https://api.github.com/repos/${repoSlug}`,
          {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'printora-admin-health',
            ...(env.GITHUB_TOKEN?.trim()
              ? { Authorization: `Bearer ${env.GITHUB_TOKEN.trim()}` }
              : {}),
          },
          forceRefresh
        )
      : Promise.resolve(null),
    !isTest && vercelApiConfigured
      ? fetchJsonCached<{
          deployments?: Array<{
            state?: string;
            url?: string;
            created?: number;
          }>;
        }>(
          `vercel:${env.VERCEL_PROJECT_ID}`,
          `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(env.VERCEL_PROJECT_ID)}&limit=1`,
          {
            Authorization: `Bearer ${env.VERCEL_TOKEN.trim()}`,
          },
          forceRefresh
        )
      : Promise.resolve(null),
  ]);

  // 1. Neon Postgres quota
  const logicalUsedMb = toMb(pgStats.dbBytes);
  const neonSyntheticBytes = neonApiData?.project?.synthetic_storage_size ?? null;
  const effectiveNeonUsedMb =
    neonSyntheticBytes && neonSyntheticBytes > 0 ? toMb(neonSyntheticBytes) : logicalUsedMb;
  const neonLimitMb = env.NEON_STORAGE_LIMIT_MB;
  const neonRemainingMb = Number(Math.max(0, neonLimitMb - effectiveNeonUsedMb).toFixed(2));
  const neonUsedPercent = Number(
    Math.min(100, (effectiveNeonUsedMb / Math.max(1, neonLimitMb)) * 100).toFixed(1)
  );
  const neonStatus = classifyPercent(neonUsedPercent);

  const neon: NeonQuotaTelemetry = {
    planLabel: neonLimitMb >= 1024 ? `Neon Free (${(neonLimitMb / 1024).toFixed(0)} GB)` : `Neon (${neonLimitMb} MB)`,
    usedMb: effectiveNeonUsedMb,
    limitMb: neonLimitMb,
    remainingMb: neonRemainingMb,
    usedPercent: neonUsedPercent,
    status: neonStatus,
    databaseBytes: pgStats.dbBytes,
    totalDeadTuples: pgStats.totalDeadTuples,
    topTables: pgStats.topTables,
    neonConsoleSynced: Boolean(neonApiData?.project),
    syntheticStorageMb: neonSyntheticBytes ? toMb(neonSyntheticBytes) : null,
    historyMb:
      neonSyntheticBytes && neonSyntheticBytes > pgStats.dbBytes
        ? toMb(neonSyntheticBytes - pgStats.dbBytes)
        : null,
    computeHoursUsed:
      typeof neonApiData?.project?.compute_time_seconds === 'number'
        ? Number((neonApiData.project.compute_time_seconds / 3600).toFixed(2))
        : null,
    networkTransferMb:
      typeof neonApiData?.project?.data_transfer_bytes === 'number'
        ? toMb(neonApiData.project.data_transfer_bytes)
        : null,
    note: neonApiData?.project
      ? 'Live Neon Management API billing telemetry (includes logical DB + WAL history).'
      : 'Logical Postgres DB size via pg_database_size. Neon Console total also includes WAL History (~25-35 MB).',
  };

  // 2. Image / Disk Storage
  const imageCacheMb = toMb(dirStats.totalBytes);
  const fileLimitMb = runningOnVercel
    ? env.VERCEL_TMP_LIMIT_MB
    : dirStats.hostDiskTotalGb
      ? Math.round(dirStats.hostDiskTotalGb * 1024)
      : env.VERCEL_TMP_LIMIT_MB;
  const fileRemainingMb = runningOnVercel
    ? Number(Math.max(0, fileLimitMb - imageCacheMb).toFixed(2))
    : dirStats.hostDiskFreeGb !== null
      ? Number((dirStats.hostDiskFreeGb * 1024).toFixed(0))
      : Number(Math.max(0, fileLimitMb - imageCacheMb).toFixed(2));
  const fileUsedPercent = runningOnVercel
    ? Number(Math.min(100, (imageCacheMb / Math.max(1, fileLimitMb)) * 100).toFixed(1))
    : dirStats.hostDiskUsedPercent ??
      Number(Math.min(100, (imageCacheMb / Math.max(1, fileLimitMb)) * 100).toFixed(1));

  const fileStorage: FileStorageTelemetry = {
    mode: runningOnVercel ? 'vercel-ephemeral-tmp' : 'local-disk',
    directory: storageDir,
    cachedFileCount: dirStats.fileCount,
    imageCacheMb,
    limitMb: fileLimitMb,
    remainingMb: fileRemainingMb,
    usedPercent: fileUsedPercent,
    status: classifyPercent(fileUsedPercent),
    hostDiskFreeGb: dirStats.hostDiskFreeGb,
    hostDiskTotalGb: dirStats.hostDiskTotalGb,
    hostDiskUsedPercent: dirStats.hostDiskUsedPercent,
  };

  // 3. Vercel Platform
  const tmpLimitMb = env.VERCEL_TMP_LIMIT_MB;
  const tmpUsedMb = runningOnVercel ? imageCacheMb : 0;
  const tmpRemainingMb = Number(Math.max(0, tmpLimitMb - tmpUsedMb).toFixed(2));
  const tmpUsedPercent = Number(
    Math.min(100, (tmpUsedMb / Math.max(1, tmpLimitMb)) * 100).toFixed(1)
  );
  const latestDeploy = vercelApiData?.deployments?.[0];

  const vercel: VercelPlatformTelemetry = {
    runningOnVercel,
    region: process.env.VERCEL_REGION || 'syd1',
    commitSha: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
    maxDurationSeconds: 30,
    payloadLimitMb: 4.5,
    monthlyTransferLimitGb: 100,
    tmpUsedMb,
    tmpLimitMb,
    tmpRemainingMb,
    tmpUsedPercent,
    status: classifyPercent(tmpUsedPercent),
    liveDeploymentState: latestDeploy?.state ?? (runningOnVercel ? 'READY' : null),
    liveDeploymentUrl: latestDeploy?.url
      ? `https://${latestDeploy.url}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : null,
    apiSynced: Boolean(latestDeploy),
    note: runningOnVercel
      ? 'Running inside Vercel serverless runtime (/tmp resets on cold starts).'
      : 'Local Node server active; Vercel serverless limits shown match vercel.json (30s timeout, 4.5 MB payload, 100 GB/mo Hobby transfer).',
  };

  // 4. GitHub Repository
  const ghUsedMb = githubApiData?.size ? Number((githubApiData.size / 1024).toFixed(2)) : 0;
  const ghLimitMb = env.GITHUB_REPO_LIMIT_MB;
  const ghRemainingMb = Number(Math.max(0, ghLimitMb - ghUsedMb).toFixed(2));
  const ghUsedPercent = Number(
    Math.min(100, (ghUsedMb / Math.max(1, ghLimitMb)) * 100).toFixed(1)
  );

  const github: GitHubRepoTelemetry = {
    repo: githubApiData?.full_name ?? repoSlug,
    usedMb: ghUsedMb,
    limitMb: ghLimitMb,
    remainingMb: ghRemainingMb,
    usedPercent: ghUsedPercent,
    status: classifyPercent(ghUsedPercent),
    visibility:
      typeof githubApiData?.private === 'boolean'
        ? githubApiData.private
          ? 'private'
          : 'public'
        : 'unknown',
    defaultBranch: githubApiData?.default_branch ?? 'main',
    lastPushedAt: githubApiData?.pushed_at ?? null,
    reachable: Boolean(githubApiData),
    note: githubApiData
      ? 'Live repository size via GitHub REST API against 1 GB recommended repo ceiling.'
      : isTest
        ? 'GitHub API lookup skipped in test environment.'
        : 'GitHub API temporarily unreachable or rate-limited; set GITHUB_TOKEN if repo is private.',
  };

  // 4b. Cloud Firestore Storage
  const fsConfigured = isFirestoreEnabledForEnv(env);
  const fsLimitMb = env.FIRESTORE_STORAGE_LIMIT_MB;
  const fsUsedMb = toMb(fsStats.measuredBytes);
  const fsUsedKb = Number((fsStats.measuredBytes / 1024).toFixed(1));
  const fsRemainingMb = Number(Math.max(0, fsLimitMb - fsUsedMb).toFixed(2));
  const fsUsedPercent = Number(
    Math.min(100, (fsUsedMb / Math.max(1, fsLimitMb)) * 100).toFixed(2)
  );
  const firestore: FirestoreQuotaTelemetry = {
    configured: fsConfigured,
    reachable: fsStats.reachable,
    projectId: fsStats.projectId,
    planLabel:
      fsLimitMb >= 1024
        ? `Firebase Spark (${(fsLimitMb / 1024).toFixed(0)} GiB)`
        : `Firestore (${fsLimitMb} MB)`,
    usedMb: fsUsedMb,
    usedKb: fsUsedKb,
    limitMb: fsLimitMb,
    remainingMb: fsRemainingMb,
    usedPercent: fsUsedPercent,
    status: fsConfigured && !fsStats.reachable && !isTest ? 'warning' : classifyPercent(fsUsedPercent),
    chatThreadsCount: fsStats.chatThreadsCount,
    chatMessagesCount: fsStats.chatMessagesCount,
    reviewsCount: fsStats.reviewsCount,
    totalDocuments: fsStats.chatThreadsCount + fsStats.reviewsCount,
    oversizedDocsCount: fsStats.oversizedDocsCount,
    dailyFreeReads: 50_000,
    dailyFreeWrites: 20_000,
    note: fsStats.reachable
      ? `Measured live across ${fsStats.chatThreadsCount} chat thread(s), ${fsStats.reviewsCount} review doc(s) & any Neon overflow collections. Spark free tier: 1 GiB storage, 50k reads/day, 20k writes/day.`
      : fsConfigured
        ? isTest
          ? 'Firestore storage probe skipped in test environment.'
          : 'Firebase credentials configured; Firestore collection metrics temporarily unavailable.'
        : 'Firebase credentials not configured; chats & reviews fall back to Neon Postgres.',
  };

  const failover = await getFailoverStatusSnapshot({
    env,
    neonUsedPct: neon.usedPercent,
    firestoreUsedPct: firestore.usedPercent,
  });

  // 5. Proactive Pre-Breakage Warnings
  const warnings: InfrastructureWarning[] = [];

  if (neon.usedPercent >= 85) {
    warnings.push({
      id: 'neon-storage-critical',
      platform: 'neon',
      severity: 'critical',
      title: `Neon Postgres is at ${neon.usedPercent}% capacity (${neon.remainingMb} MB left)`,
      detail: `Database uses ${neon.usedMb} MB of ${neon.limitMb} MB. Writes will fail if quota fills.`,
      actionHint:
        'Purge old catalog_sync_logs / archived records immediately or upgrade Neon storage quota.',
      usedPercent: neon.usedPercent,
    });
  } else if (neon.usedPercent >= 70) {
    warnings.push({
      id: 'neon-storage-warning',
      platform: 'neon',
      severity: 'warning',
      title: `Neon Postgres storage reaching ${neon.usedPercent}% (${neon.remainingMb} MB left)`,
      detail: `Database is currently ${neon.usedMb} MB of ${neon.limitMb} MB.`,
      actionHint: 'Avoid redundant full catalog imports or archive unused models before hitting 85%.',
      usedPercent: neon.usedPercent,
    });
  }

  if (pgStats.totalDeadTuples >= 5_000 || (!isTest && archivedProducts >= 250)) {
    warnings.push({
      id: 'neon-bloat-warning',
      platform: 'neon',
      severity: 'warning',
      title: 'Database bloat detected (archived rows / dead tuples)',
      detail: `${archivedProducts} archived products and ${pgStats.totalDeadTuples.toLocaleString('en-IN')} dead tuples are occupying Neon space.`,
      actionHint: 'Run a cleanup/VACUUM to reclaim Neon Postgres storage.',
    });
  }

  if (runningOnVercel && vercel.tmpUsedPercent >= 75) {
    warnings.push({
      id: 'vercel-tmp-warning',
      platform: 'vercel',
      severity: vercel.tmpUsedPercent >= 85 ? 'critical' : 'warning',
      title: `Vercel /tmp cache at ${vercel.tmpUsedPercent}% (${vercel.tmpRemainingMb} MB left)`,
      detail: `${dirStats.fileCount} cached images in /tmp (${vercel.tmpUsedMb} MB of ${vercel.tmpLimitMb} MB).`,
      actionHint: 'Disable image pre-caching during massive syncs so Vercel only caches on demand.',
      usedPercent: vercel.tmpUsedPercent,
    });
  }

  if (!isTest && !runningOnVercel && dirStats.hostDiskFreeGb !== null && dirStats.hostDiskFreeGb < 3) {
    warnings.push({
      id: 'local-disk-low',
      platform: 'storage',
      severity: dirStats.hostDiskFreeGb < 1 ? 'critical' : 'warning',
      title: `Low host drive space (${dirStats.hostDiskFreeGb} GB free)`,
      detail: `Image cache in ${storageDir} uses ${imageCacheMb} MB (${dirStats.fileCount} files).`,
      actionHint: 'Free disk space or clear unused cached images before running large local syncs.',
      usedPercent: dirStats.hostDiskUsedPercent ?? undefined,
    });
  }

  if (github.reachable && github.usedPercent >= 70) {
    warnings.push({
      id: 'github-repo-warning',
      platform: 'github',
      severity: github.usedPercent >= 85 ? 'critical' : 'warning',
      title: `GitHub repo size at ${github.usedPercent}% (${github.remainingMb} MB left of ${github.limitMb} MB)`,
      detail: `${github.repo} is ${github.usedMb} MB. Large binary commits slow Vercel deploys.`,
      actionHint: 'Keep images/3MF binaries out of git commits and use external/DB storage.',
      usedPercent: github.usedPercent,
    });
  }

  if (firestore.reachable && firestore.usedPercent >= 85) {
    warnings.push({
      id: 'firestore-storage-critical',
      platform: 'firestore',
      severity: 'critical',
      title: `Cloud Firestore storage at ${firestore.usedPercent}% (${firestore.remainingMb} MB left)`,
      detail: `Collections support_chats + product_reviews use ${firestore.usedMb} MB of ${firestore.limitMb} MB.`,
      actionHint: 'Archive resolved chats or review media, or upgrade Firebase Blaze billing.',
      usedPercent: firestore.usedPercent,
    });
  } else if (firestore.reachable && firestore.usedPercent >= 70) {
    warnings.push({
      id: 'firestore-storage-warning',
      platform: 'firestore',
      severity: 'warning',
      title: `Cloud Firestore storage reaching ${firestore.usedPercent}% (${firestore.remainingMb} MB left)`,
      detail: `Collections use ${firestore.usedMb} MB of ${firestore.limitMb} MB.`,
      actionHint: 'Prune resolved support threads or oversized review attachments before 85%.',
      usedPercent: firestore.usedPercent,
    });
  }

  if (firestore.oversizedDocsCount > 0) {
    warnings.push({
      id: 'firestore-doc-size-warning',
      platform: 'firestore',
      severity: 'warning',
      title: `${firestore.oversizedDocsCount} Firestore doc(s) approaching 1 MiB document cap`,
      detail: 'Firestore rejects writes if a single chat thread or photo-rich review exceeds 1 MiB.',
      actionHint: 'Trim huge base64 review photos or split long chat histories.',
    });
  }

  if (failedSync24h > 0) {
    warnings.push({
      id: 'sync-failures-recent',
      platform: 'sync',
      severity: 'warning',
      title: `${failedSync24h} catalog sync run(s) failed in the last 24h`,
      detail: 'Usually caused by exhausted FetchLayer credits or hitting Vercel 30s serverless timeout.',
      actionHint: 'Check Sync Sources / FetchLayer key quota or run batches under 250 models on Vercel.',
    });
  }

  if (failedImages > 50) {
    warnings.push({
      id: 'failed-images-high',
      platform: 'storage',
      severity: 'warning',
      title: `${failedImages} product images failed caching`,
      detail: 'Storefront cards fall back to source URLs or placeholders when image fetches fail.',
      actionHint: 'Run a smaller sync or inspect upstream MakerWorld CDN reachability.',
    });
  }

  if (!isTest && memoryHeapTotalMb >= 64) {
    const heapPercent = Number(((memoryHeapUsedMb / memoryHeapTotalMb) * 100).toFixed(1));
    if (heapPercent >= 88) {
      warnings.push({
        id: 'node-heap-pressure',
        platform: 'runtime',
        severity: 'warning',
        title: `Node.js memory heap at ${heapPercent}% (${memoryHeapUsedMb} / ${memoryHeapTotalMb} MB)`,
        detail: 'High memory usage during concurrent image processing or large catalog responses.',
        actionHint: 'Click Clear Catalog Cache or reduce sync batch size.',
        usedPercent: heapPercent,
      });
    }
  }

  if (failover.active) {
    warnings.push({
      id: 'neon-firestore-failover-active',
      platform: 'firestore',
      severity: 'info',
      title: `Emergency Neon -> Firestore failover ACTIVE (Neon ${neon.usedPercent}% >= ${failover.thresholdPct}%)`,
      detail: 'Heavy MakerWorld payloads, analytics events, and new leads are spilling to Cloud Firestore automatically with zero duplication.',
      actionHint: 'Run Safe Offload in System Health if needed to reclaim additional Neon space.',
    });
  }

  return {
    neon,
    firestore,
    fileStorage,
    vercel,
    github,
    failover,
    warnings,
  };
}
