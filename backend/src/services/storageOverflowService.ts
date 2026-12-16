import crypto from 'node:crypto';
import zlib from 'node:zlib';
import type { PrismaClient } from '@prisma/client';
import type { AppEnv } from '../config/env.js';
import {
  getFirestoreClient,
  isFirestoreConfigured,
  isFirestoreEnabledForEnv,
} from '../db/firestore.js';

export const OVERFLOW_COLLECTIONS = {
  makerworldPayloads: 'neon_overflow_payloads',
  syncLogs: 'overflow_sync_logs',
  analyticsEvents: 'overflow_analytics_events',
  notifications: 'overflow_notifications',
  leads: 'overflow_leads',
} as const;

export interface OffloadedRawPayloadStub {
  __offloadedToFirestore: true;
  collection: string;
  docId: string;
  compressed: boolean;
  originalBytes: number;
  offloadedAt: string;
}

export interface OverflowAnalyticsEventInput {
  id?: string;
  visitorKey: string;
  userId: string | null;
  eventType: string;
  productId: string | null;
  productName: string | null;
  categorySlug: string | null;
  categoryName: string | null;
  searchQuery: string | null;
  quantity: number;
  pagePath: string | null;
  createdAt?: string;
}

export interface OverflowLeadRecord {
  id: string;
  type: 'LEAD' | 'FEEDBACK' | 'BULK_INQUIRY' | 'SUPPORT';
  name: string;
  phone: string | null;
  email: string | null;
  companyOrCity: string | null;
  subject: string;
  message: string;
  rating: number | null;
  sourcePage: string;
  status: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'RESOLVED' | 'ARCHIVED';
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FailoverRunSummary {
  triggeredAt: string;
  reason: 'auto_threshold' | 'manual';
  neonBeforeMb: number;
  neonAfterMb: number;
  payloadsOffloaded: number;
  logsArchived: number;
  analyticsArchived: number;
  notificationsArchived: number;
  skippedReason?: string;
}

export interface FailoverStatusSnapshot {
  configured: boolean;
  active: boolean;
  thresholdPct: number;
  firestoreCeilingPct: number;
  neonUsedPct: number;
  firestoreUsedPct: number;
  offloadedPayloadsCount: number;
  archivedLogsCount: number;
  spilledAnalyticsCount: number;
  spilledLeadsCount: number;
  archivedNotificationsCount: number;
  lastOffload: FailoverRunSummary | null;
}

const PRESSURE_CACHE_MS = 60 * 1000;
let cachedPressure: {
  checkedAt: number;
  neonUsedMb: number;
  neonUsedPct: number;
  active: boolean;
} | null = null;
let inFlightOffload: Promise<FailoverRunSummary> | null = null;
let lastOffloadSummary: FailoverRunSummary | null = null;

function toMb(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

export function isOffloadedStub(rawPayload: unknown): rawPayload is OffloadedRawPayloadStub {
  return Boolean(
    rawPayload &&
      typeof rawPayload === 'object' &&
      !Array.isArray(rawPayload) &&
      (rawPayload as Record<string, unknown>).__offloadedToFirestore === true
  );
}

/**
 * Stores a MakerWorld rawPayload JSON deterministically in Firestore using
 * `makerworldModelId` as the document ID, verifies persistence, and returns
 * a compact Postgres stub so Neon keeps zero heavy JSON duplication.
 */
export async function offloadMakerWorldRawPayloadToFirestore(params: {
  makerworldModelId: string;
  providerSource: string;
  makerworldUrl: string;
  rawPayload: unknown;
}): Promise<OffloadedRawPayloadStub> {
  const db = getFirestoreClient();
  const docId = params.makerworldModelId.replace(/[^a-zA-Z0-9._-]/g, '_');
  const jsonText = JSON.stringify(params.rawPayload ?? {});
  const originalBytes = Buffer.byteLength(jsonText, 'utf8');
  const now = new Date().toISOString();

  // Compress large JSON blobs (> 350 KB) so Firestore's 1 MiB/doc cap is never breached
  const shouldCompress = originalBytes > 350 * 1024;
  const payloadEncoded = shouldCompress
    ? zlib.gzipSync(Buffer.from(jsonText, 'utf8')).toString('base64')
    : jsonText;

  const docRef = db.collection(OVERFLOW_COLLECTIONS.makerworldPayloads).doc(docId);
  await docRef.set({
    makerworldModelId: params.makerworldModelId,
    providerSource: params.providerSource,
    makerworldUrl: params.makerworldUrl,
    compressed: shouldCompress,
    originalBytes,
    payload: payloadEncoded,
    updatedAt: now,
  });

  // Verify-before-trim guarantee: confirm document exists in Firestore
  const verifySnap = await docRef.get();
  if (!verifySnap.exists) {
    throw new Error(`Firestore verification failed for payload ${docId}`);
  }

  return {
    __offloadedToFirestore: true,
    collection: OVERFLOW_COLLECTIONS.makerworldPayloads,
    docId,
    compressed: shouldCompress,
    originalBytes,
    offloadedAt: now,
  };
}

/**
 * Transparently resolves a MakerWorld rawPayload whether it lives in Neon or
 * was offloaded into Cloud Firestore.
 */
export async function resolveMakerWorldRawPayload(
  rawPayload: unknown
): Promise<Record<string, unknown> | null> {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return null;
  }
  if (!isOffloadedStub(rawPayload)) {
    return rawPayload as Record<string, unknown>;
  }
  if (!isFirestoreConfigured()) {
    return null;
  }
  try {
    const db = getFirestoreClient();
    const snap = await db
      .collection(rawPayload.collection || OVERFLOW_COLLECTIONS.makerworldPayloads)
      .doc(rawPayload.docId)
      .get();
    if (!snap.exists) return null;
    const data = snap.data() as { payload?: string; compressed?: boolean };
    if (!data?.payload) return null;
    const jsonString = data.compressed
      ? zlib.gunzipSync(Buffer.from(data.payload, 'base64')).toString('utf8')
      : data.payload;
    const parsed = JSON.parse(jsonString);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function isNeonOverflowActive(params: {
  prisma: PrismaClient;
  env: AppEnv;
  forceRefresh?: boolean;
}): Promise<{ active: boolean; neonUsedMb: number; neonUsedPct: number }> {
  const { prisma, env, forceRefresh = false } = params;
  if (env.NODE_ENV === 'test' || !isFirestoreEnabledForEnv(env)) {
    return { active: false, neonUsedMb: 0, neonUsedPct: 0 };
  }

  if (
    !forceRefresh &&
    cachedPressure &&
    Date.now() - cachedPressure.checkedAt < PRESSURE_CACHE_MS
  ) {
    return {
      active: cachedPressure.active,
      neonUsedMb: cachedPressure.neonUsedMb,
      neonUsedPct: cachedPressure.neonUsedPct,
    };
  }

  try {
    if (typeof prisma.$queryRawUnsafe !== 'function') {
      return { active: false, neonUsedMb: 0, neonUsedPct: 0 };
    }
    const rows = await prisma.$queryRawUnsafe<Array<{ db_bytes: bigint | number | string }>>(
      'SELECT pg_database_size(current_database())::bigint AS db_bytes'
    );
    const dbBytes = Number(rows?.[0]?.db_bytes ?? 0);
    const neonUsedMb = toMb(dbBytes);
    const neonUsedPct = Number(
      Math.min(100, (neonUsedMb / Math.max(1, env.NEON_STORAGE_LIMIT_MB)) * 100).toFixed(1)
    );
    const active = neonUsedPct >= env.NEON_OVERFLOW_THRESHOLD_PCT;
    cachedPressure = {
      checkedAt: Date.now(),
      neonUsedMb,
      neonUsedPct,
      active,
    };
    return { active, neonUsedMb, neonUsedPct };
  } catch {
    return { active: false, neonUsedMb: 0, neonUsedPct: 0 };
  }
}

async function queryCurrentNeonMb(prisma: PrismaClient): Promise<number> {
  if (typeof prisma.$queryRawUnsafe !== 'function') return 0;
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ db_bytes: bigint | number | string }>>(
      'SELECT pg_database_size(current_database())::bigint AS db_bytes'
    );
    return toMb(Number(rows?.[0]?.db_bytes ?? 0));
  } catch {
    return 0;
  }
}

/**
 * Safely moves heavy JSON payloads and cold historical records from Neon Postgres
 * into Cloud Firestore with:
 * - Zero duplication (deterministic Postgres UUID / makerworldModelId doc keys)
 * - Zero data loss (writes & verifies every Firestore doc before trimming/deleting from Neon)
 */
export async function runNeonToFirestoreOffload(params: {
  prisma: PrismaClient;
  env: AppEnv;
  reason: 'auto_threshold' | 'manual';
  maxPayloads?: number;
  maxLogs?: number;
  maxEvents?: number;
  maxNotifications?: number;
}): Promise<FailoverRunSummary> {
  if (inFlightOffload) {
    return inFlightOffload;
  }

  const job = (async (): Promise<FailoverRunSummary> => {
    const {
      prisma,
      env,
      reason,
      maxPayloads = 150,
      maxLogs = 200,
      maxEvents = 400,
      maxNotifications = 200,
    } = params;

    const triggeredAt = new Date().toISOString();
    const neonBeforeMb = await queryCurrentNeonMb(prisma);

    if (env.NODE_ENV === 'test' || !isFirestoreEnabledForEnv(env)) {
      return {
        triggeredAt,
        reason,
        neonBeforeMb,
        neonAfterMb: neonBeforeMb,
        payloadsOffloaded: 0,
        logsArchived: 0,
        analyticsArchived: 0,
        notificationsArchived: 0,
        skippedReason:
          env.NODE_ENV === 'test'
            ? 'Skipped in test environment.'
            : 'Cloud Firestore is not configured.',
      };
    }

    const db = getFirestoreClient();
    let payloadsOffloaded = 0;
    let logsArchived = 0;
    let analyticsArchived = 0;
    let notificationsArchived = 0;

    // 1. Offload heavy MakerWorld raw_payload JSON blobs -> neon_overflow_payloads/{makerworldModelId}
    const mwCandidates = await prisma.makerWorldModel.findMany({
      take: maxPayloads * 2,
      orderBy: { lastSyncedAt: 'asc' },
      select: {
        id: true,
        makerworldModelId: true,
        providerSource: true,
        makerworldUrl: true,
        rawPayload: true,
      },
    });

    for (const row of mwCandidates) {
      if (payloadsOffloaded >= maxPayloads) break;
      if (isOffloadedStub(row.rawPayload)) continue;
      try {
        const stub = await offloadMakerWorldRawPayloadToFirestore({
          makerworldModelId: row.makerworldModelId,
          providerSource: row.providerSource,
          makerworldUrl: row.makerworldUrl,
          rawPayload: row.rawPayload,
        });
        await prisma.makerWorldModel.update({
          where: { id: row.id },
          data: { rawPayload: stub as unknown as object },
        });
        payloadsOffloaded++;
      } catch {
        // Leave row untouched in Neon if Firestore write/verify fails (zero data loss)
      }
    }

    // 2. Archive cold catalog_sync_logs beyond most recent 25 rows -> overflow_sync_logs/{id}
    const recentLogKeep = await prisma.catalogSyncLog.findMany({
      orderBy: { startedAt: 'desc' },
      take: 25,
      select: { id: true },
    });
    const keepLogIds = recentLogKeep.map((l) => l.id);
    const oldLogs = await prisma.catalogSyncLog.findMany({
      where: keepLogIds.length > 0 ? { id: { notIn: keepLogIds } } : undefined,
      orderBy: { startedAt: 'asc' },
      take: maxLogs,
    });

    if (oldLogs.length > 0) {
      const refs: FirebaseFirestore.DocumentReference[] = [];
      const batch = db.batch();
      for (const log of oldLogs) {
        const ref = db.collection(OVERFLOW_COLLECTIONS.syncLogs).doc(log.id);
        refs.push(ref);
        batch.set(ref, {
          ...log,
          startedAt: log.startedAt.toISOString(),
          finishedAt: log.finishedAt?.toISOString() ?? null,
          archivedAt: triggeredAt,
        });
      }
      await batch.commit();
      const snaps = await db.getAll(...refs);
      const verifiedLogIds = snaps.filter((s) => s.exists).map((s) => s.id);
      if (verifiedLogIds.length > 0) {
        const del = await prisma.catalogSyncLog.deleteMany({
          where: { id: { in: verifiedLogIds } },
        });
        logsArchived = del.count;
      }
    }

    // 3. Archive cold store_analytics_events older than 14 days (or beyond 7 days on emergency) -> overflow_analytics_events/{id}
    const eventCutoff = new Date(
      Date.now() - (reason === 'auto_threshold' ? 7 : 14) * 24 * 60 * 60 * 1000
    );
    const oldEvents = await prisma.storeAnalyticsEvent.findMany({
      where: { createdAt: { lt: eventCutoff } },
      orderBy: { createdAt: 'asc' },
      take: maxEvents,
    });

    if (oldEvents.length > 0) {
      const refs: FirebaseFirestore.DocumentReference[] = [];
      const batch = db.batch();
      for (const ev of oldEvents) {
        const ref = db.collection(OVERFLOW_COLLECTIONS.analyticsEvents).doc(ev.id);
        refs.push(ref);
        batch.set(ref, {
          id: ev.id,
          visitorKey: ev.visitorKey,
          userId: ev.userId,
          eventType: ev.eventType,
          productId: ev.productId,
          productName: ev.productName,
          categorySlug: ev.categorySlug,
          categoryName: ev.categoryName,
          searchQuery: ev.searchQuery,
          quantity: ev.quantity,
          pagePath: ev.pagePath,
          createdAt: ev.createdAt.toISOString(),
        });
      }
      await batch.commit();
      const snaps = await db.getAll(...refs);
      const verifiedEventIds = snaps.filter((s) => s.exists).map((s) => s.id);
      if (verifiedEventIds.length > 0) {
        const del = await prisma.storeAnalyticsEvent.deleteMany({
          where: { id: { in: verifiedEventIds } },
        });
        analyticsArchived = del.count;
      }
    }

    // 4. Archive old read notifications (> 30 days) -> overflow_notifications/{id}
    const notifCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const oldNotifs = await prisma.notification.findMany({
      where: { isRead: true, createdAt: { lt: notifCutoff } },
      orderBy: { createdAt: 'asc' },
      take: maxNotifications,
    });

    if (oldNotifs.length > 0) {
      const refs: FirebaseFirestore.DocumentReference[] = [];
      const batch = db.batch();
      for (const n of oldNotifs) {
        const ref = db.collection(OVERFLOW_COLLECTIONS.notifications).doc(n.id);
        refs.push(ref);
        batch.set(ref, {
          id: n.id,
          userId: n.userId,
          title: n.title,
          body: n.body,
          type: n.type,
          linkUrl: n.linkUrl,
          isRead: n.isRead,
          createdAt: n.createdAt.toISOString(),
        });
      }
      await batch.commit();
      const snaps = await db.getAll(...refs);
      const verifiedNotifIds = snaps.filter((s) => s.exists).map((s) => s.id);
      if (verifiedNotifIds.length > 0) {
        const del = await prisma.notification.deleteMany({
          where: { id: { in: verifiedNotifIds } },
        });
        notificationsArchived = del.count;
      }
    }

    if (
      (payloadsOffloaded > 0 || logsArchived > 0 || analyticsArchived > 0 || notificationsArchived > 0) &&
      typeof prisma.$executeRawUnsafe === 'function'
    ) {
      for (const tbl of [
        'makerworld_models',
        'catalog_sync_logs',
        'store_analytics_events',
        'notifications',
      ]) {
        await prisma.$executeRawUnsafe(`VACUUM ANALYZE ${tbl}`).catch(() => {});
      }
    }

    const neonAfterMb = await queryCurrentNeonMb(prisma);
    cachedPressure = null;

    const summary: FailoverRunSummary = {
      triggeredAt,
      reason,
      neonBeforeMb,
      neonAfterMb,
      payloadsOffloaded,
      logsArchived,
      analyticsArchived,
      notificationsArchived,
    };
    lastOffloadSummary = summary;
    return summary;
  })().finally(() => {
    inFlightOffload = null;
  });

  inFlightOffload = job;
  return job;
}

export async function spillAnalyticsEventToFirestore(
  event: OverflowAnalyticsEventInput
): Promise<string> {
  const db = getFirestoreClient();
  const id = event.id ?? crypto.randomUUID();
  const createdAt = event.createdAt ?? new Date().toISOString();
  await db.collection(OVERFLOW_COLLECTIONS.analyticsEvents).doc(id).set({
    id,
    visitorKey: event.visitorKey,
    userId: event.userId,
    eventType: event.eventType,
    productId: event.productId,
    productName: event.productName,
    categorySlug: event.categorySlug,
    categoryName: event.categoryName,
    searchQuery: event.searchQuery,
    quantity: event.quantity,
    pagePath: event.pagePath,
    createdAt,
  });
  return id;
}

export async function listFirestoreOverflowAnalyticsEventsSince(since: Date): Promise<
  Array<{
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
  }>
> {
  if (!isFirestoreConfigured()) return [];
  try {
    const db = getFirestoreClient();
    const snap = await db
      .collection(OVERFLOW_COLLECTIONS.analyticsEvents)
      .where('createdAt', '>=', since.toISOString())
      .get();
    return snap.docs.map((d) => {
      const data = d.data() as OverflowAnalyticsEventInput & { createdAt: string };
      return {
        id: data.id ?? d.id,
        visitorKey: data.visitorKey,
        eventType: data.eventType,
        productId: data.productId ?? null,
        productName: data.productName ?? null,
        categorySlug: data.categorySlug ?? null,
        categoryName: data.categoryName ?? null,
        searchQuery: data.searchQuery ?? null,
        quantity: Number(data.quantity ?? 1),
        createdAt: new Date(data.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function spillLeadToFirestore(
  input: Omit<OverflowLeadRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<OverflowLeadRecord> {
  const db = getFirestoreClient();
  const id = input.id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const record: OverflowLeadRecord = {
    id,
    type: input.type,
    name: input.name,
    phone: input.phone,
    email: input.email,
    companyOrCity: input.companyOrCity,
    subject: input.subject,
    message: input.message,
    rating: input.rating,
    sourcePage: input.sourcePage,
    status: input.status,
    adminNotes: input.adminNotes,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection(OVERFLOW_COLLECTIONS.leads).doc(id).set(record);
  return record;
}

export async function listFirestoreOverflowLeads(): Promise<OverflowLeadRecord[]> {
  if (!isFirestoreConfigured()) return [];
  try {
    const db = getFirestoreClient();
    const snap = await db.collection(OVERFLOW_COLLECTIONS.leads).get();
    return snap.docs.map((d) => ({ ...(d.data() as OverflowLeadRecord), id: d.id }));
  } catch {
    return [];
  }
}

export async function updateFirestoreOverflowLead(
  id: string,
  patch: Partial<Pick<OverflowLeadRecord, 'status' | 'type' | 'adminNotes'>>
): Promise<OverflowLeadRecord | null> {
  if (!isFirestoreConfigured()) return null;
  const db = getFirestoreClient();
  const ref = db.collection(OVERFLOW_COLLECTIONS.leads).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const current = snap.data() as OverflowLeadRecord;
  const updated: OverflowLeadRecord = {
    ...current,
    id: snap.id,
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.type !== undefined ? { type: patch.type } : {}),
    ...(patch.adminNotes !== undefined ? { adminNotes: patch.adminNotes } : {}),
    updatedAt: new Date().toISOString(),
  };
  await ref.set(updated);
  return updated;
}

export async function deleteFirestoreOverflowLead(id: string): Promise<boolean> {
  if (!isFirestoreConfigured()) return false;
  const db = getFirestoreClient();
  const ref = db.collection(OVERFLOW_COLLECTIONS.leads).doc(id);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.delete();
  return true;
}

export async function getFailoverStatusSnapshot(params: {
  env: AppEnv;
  neonUsedPct: number;
  firestoreUsedPct: number;
}): Promise<FailoverStatusSnapshot> {
  const { env, neonUsedPct, firestoreUsedPct } = params;
  const configured = isFirestoreEnabledForEnv(env) && env.NODE_ENV !== 'test';
  const active =
    configured &&
    neonUsedPct >= env.NEON_OVERFLOW_THRESHOLD_PCT &&
    firestoreUsedPct < env.FIRESTORE_SAFE_CEILING_PCT;

  let offloadedPayloadsCount = 0;
  let archivedLogsCount = 0;
  let spilledAnalyticsCount = 0;
  let spilledLeadsCount = 0;
  let archivedNotificationsCount = 0;

  if (configured && env.NODE_ENV !== 'test') {
    try {
      const db = getFirestoreClient();
      const [pCnt, lCnt, aCnt, leadCnt, nCnt] = await Promise.all([
        db.collection(OVERFLOW_COLLECTIONS.makerworldPayloads).count().get(),
        db.collection(OVERFLOW_COLLECTIONS.syncLogs).count().get(),
        db.collection(OVERFLOW_COLLECTIONS.analyticsEvents).count().get(),
        db.collection(OVERFLOW_COLLECTIONS.leads).count().get(),
        db.collection(OVERFLOW_COLLECTIONS.notifications).count().get(),
      ]);
      offloadedPayloadsCount = pCnt.data().count;
      archivedLogsCount = lCnt.data().count;
      spilledAnalyticsCount = aCnt.data().count;
      spilledLeadsCount = leadCnt.data().count;
      archivedNotificationsCount = nCnt.data().count;
    } catch {
      // ignore count error
    }
  }

  return {
    configured,
    active,
    thresholdPct: env.NEON_OVERFLOW_THRESHOLD_PCT,
    firestoreCeilingPct: env.FIRESTORE_SAFE_CEILING_PCT,
    neonUsedPct,
    firestoreUsedPct,
    offloadedPayloadsCount,
    archivedLogsCount,
    spilledAnalyticsCount,
    spilledLeadsCount,
    archivedNotificationsCount,
    lastOffload: lastOffloadSummary,
  };
}
