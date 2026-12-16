import crypto from 'node:crypto';
import { getFirestoreClient } from '../db/firestore.js';

export type FirestoreChatStatus = 'OPEN' | 'PENDING' | 'RESOLVED';
export type FirestoreChatSenderType = 'CUSTOMER' | 'ADMIN' | 'SYSTEM';

export interface FirestoreChatMessage {
  id: string;
  senderType: FirestoreChatSenderType;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface FirestoreChatThread {
  id: string;
  guestToken: string | null;
  userId: string | null;
  customerName: string;
  customerPhone: string | null;
  customerEmail: string | null;
  subject: string;
  channel: string;
  status: FirestoreChatStatus;
  unreadAdminCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  messages: FirestoreChatMessage[];
}

export interface FirestoreProductReview {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  variantLabel: string | null;
  photoUrls?: string[];
  helpfulCount?: number;
  isVerifiedPurchase: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const CHATS_COLLECTION = 'support_chats';
const REVIEWS_COLLECTION = 'product_reviews';

// ---------------------------------------------------------------------------
// Support Chats (Firestore: support_chats)
// ---------------------------------------------------------------------------

export async function listSupportChatsForCaller(params: {
  userId?: string | null;
  guestToken?: string | null;
}): Promise<FirestoreChatThread[]> {
  const { userId, guestToken } = params;
  if (!userId && !guestToken) return [];

  const db = getFirestoreClient();
  const col = db.collection(CHATS_COLLECTION);

  const queries: Array<Promise<FirebaseFirestore.QuerySnapshot>> = [];
  if (userId) queries.push(col.where('userId', '==', userId).get());
  if (guestToken) queries.push(col.where('guestToken', '==', guestToken).get());

  const snaps = await Promise.all(queries);
  const byId = new Map<string, FirestoreChatThread>();
  for (const snap of snaps) {
    for (const doc of snap.docs) {
      const data = doc.data() as FirestoreChatThread;
      byId.set(doc.id, { ...data, id: doc.id, messages: data.messages ?? [] });
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
    .slice(0, 10);
}

export async function listAllAdminChats(
  status: 'ALL' | FirestoreChatStatus = 'ALL'
): Promise<FirestoreChatThread[]> {
  const db = getFirestoreClient();
  const snap =
    status === 'ALL'
      ? await db.collection(CHATS_COLLECTION).get()
      : await db.collection(CHATS_COLLECTION).where('status', '==', status).get();

  return snap.docs
    .map((doc) => {
      const data = doc.data() as FirestoreChatThread;
      return { ...data, id: doc.id, messages: data.messages ?? [] };
    })
    .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export async function getFirestoreChatById(id: string): Promise<FirestoreChatThread | null> {
  const db = getFirestoreClient();
  const doc = await db.collection(CHATS_COLLECTION).doc(id).get();
  if (!doc.exists) return null;
  const data = doc.data() as FirestoreChatThread;
  return { ...data, id: doc.id, messages: data.messages ?? [] };
}

export async function createFirestoreChatThread(params: {
  id?: string;
  guestToken?: string | null;
  userId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  subject: string;
  channel?: string;
  status?: FirestoreChatStatus;
  unreadAdminCount?: number;
  initialSenderType: FirestoreChatSenderType;
  initialSenderName: string;
  initialBody: string;
  createdAt?: string;
}): Promise<FirestoreChatThread> {
  const db = getFirestoreClient();
  const now = params.createdAt ?? new Date().toISOString();
  const id = params.id ?? crypto.randomUUID();
  const msg: FirestoreChatMessage = {
    id: crypto.randomUUID(),
    senderType: params.initialSenderType,
    senderName: params.initialSenderName,
    body: params.initialBody,
    createdAt: now,
  };

  const thread: FirestoreChatThread = {
    id,
    guestToken: params.guestToken ?? null,
    userId: params.userId ?? null,
    customerName: params.customerName,
    customerPhone: params.customerPhone ?? null,
    customerEmail: params.customerEmail ?? null,
    subject: params.subject,
    channel: params.channel ?? 'WEB_CHAT',
    status: params.status ?? 'OPEN',
    unreadAdminCount: params.unreadAdminCount ?? 1,
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
    messages: [msg],
  };

  await db.collection(CHATS_COLLECTION).doc(id).set(thread);
  return thread;
}

export async function appendFirestoreChatMessage(params: {
  threadId: string;
  senderType: FirestoreChatSenderType;
  senderName: string;
  body: string;
  nextStatus?: FirestoreChatStatus;
  incrementUnreadAdmin?: boolean;
  resetUnreadAdmin?: boolean;
}): Promise<{ message: FirestoreChatMessage; thread: FirestoreChatThread } | null> {
  const db = getFirestoreClient();
  const docRef = db.collection(CHATS_COLLECTION).doc(params.threadId);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    if (!snap.exists) return null;

    const current = snap.data() as FirestoreChatThread;
    const now = new Date().toISOString();
    const message: FirestoreChatMessage = {
      id: crypto.randomUUID(),
      senderType: params.senderType,
      senderName: params.senderName,
      body: params.body,
      createdAt: now,
    };

    const nextUnread = params.resetUnreadAdmin
      ? 0
      : params.incrementUnreadAdmin
        ? (current.unreadAdminCount ?? 0) + 1
        : current.unreadAdminCount ?? 0;

    const nextStatus =
      params.nextStatus ??
      (params.senderType === 'CUSTOMER'
        ? 'OPEN'
        : current.status === 'RESOLVED'
          ? 'OPEN'
          : current.status);

    const updated: FirestoreChatThread = {
      ...current,
      id: snap.id,
      status: nextStatus,
      unreadAdminCount: nextUnread,
      lastMessageAt: now,
      updatedAt: now,
      messages: [...(current.messages ?? []), message],
    };

    tx.set(docRef, updated);
    return { message, thread: updated };
  });
}

export async function updateFirestoreChatThread(
  id: string,
  patch: {
    status?: FirestoreChatStatus;
    subject?: string;
    unreadAdminCount?: number;
  }
): Promise<FirestoreChatThread | null> {
  const db = getFirestoreClient();
  const docRef = db.collection(CHATS_COLLECTION).doc(id);
  const snap = await docRef.get();
  if (!snap.exists) return null;

  const current = snap.data() as FirestoreChatThread;
  const updated: FirestoreChatThread = {
    ...current,
    id: snap.id,
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.subject !== undefined ? { subject: patch.subject } : {}),
    ...(patch.unreadAdminCount !== undefined
      ? { unreadAdminCount: patch.unreadAdminCount }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  await docRef.set(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Product Reviews / Comments (Firestore: product_reviews)
// ---------------------------------------------------------------------------

export async function listFirestoreProductReviews(
  productId: string,
  limit = 50
): Promise<FirestoreProductReview[]> {
  const db = getFirestoreClient();
  const snap = await db
    .collection(REVIEWS_COLLECTION)
    .where('productId', '==', productId)
    .get();

  return snap.docs
    .map((d) => ({ ...(d.data() as FirestoreProductReview), id: d.id }))
    .filter((r) => !r.deletedAt)
    .sort((a, b) => {
      const helpDiff = (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0);
      if (helpDiff !== 0) return helpDiff;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, limit);
}

export async function listAllActiveFirestoreReviews(): Promise<FirestoreProductReview[]> {
  const db = getFirestoreClient();
  const snap = await db.collection(REVIEWS_COLLECTION).get();
  return snap.docs
    .map((d) => ({ ...(d.data() as FirestoreProductReview), id: d.id }))
    .filter((r) => !r.deletedAt);
}

export async function upsertFirestoreProductReview(params: {
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  variantLabel: string | null;
  photoUrls?: string[];
  helpfulCount?: number;
  isVerifiedPurchase: boolean;
  existingId?: string;
  createdAt?: string;
}): Promise<{
  review: FirestoreProductReview;
  ratingAvg: number;
  reviewCount: number;
}> {
  const db = getFirestoreClient();
  const docId = `${params.productId}_${params.userId}`;
  const docRef = db.collection(REVIEWS_COLLECTION).doc(docId);
  const existingSnap = await docRef.get();
  const existing = existingSnap.exists
    ? (existingSnap.data() as FirestoreProductReview)
    : null;
  const now = new Date().toISOString();

  const review: FirestoreProductReview = {
    id: existing?.id ?? params.existingId ?? docId,
    productId: params.productId,
    userId: params.userId,
    userName: params.userName,
    rating: params.rating,
    title: params.title,
    comment: params.comment,
    variantLabel: params.variantLabel,
    photoUrls: params.photoUrls ?? existing?.photoUrls ?? [],
    helpfulCount: params.helpfulCount ?? existing?.helpfulCount ?? 0,
    isVerifiedPurchase: params.isVerifiedPurchase,
    deletedAt: null,
    createdAt: existing?.createdAt ?? params.createdAt ?? now,
    updatedAt: now,
  };

  await docRef.set(review);

  const active = await listFirestoreProductReviews(params.productId, 1000);
  const reviewCount = active.length;
  const ratingAvg =
    reviewCount > 0
      ? Number(
          (active.reduce((sum, r) => sum + Number(r.rating), 0) / reviewCount).toFixed(2)
        )
      : 0;

  return { review, ratingAvg, reviewCount };
}

export async function softDeleteFirestoreProductReview(
  productId: string,
  reviewId: string
): Promise<{ ratingAvg: number; reviewCount: number } | null> {
  const db = getFirestoreClient();
  const col = db.collection(REVIEWS_COLLECTION);

  let targetDoc = await col.doc(reviewId).get();
  if (!targetDoc.exists) {
    const byField = await col.where('productId', '==', productId).get();
    const match = byField.docs.find((d) => {
      const data = d.data() as FirestoreProductReview;
      return d.id === reviewId || data.id === reviewId;
    });
    if (!match) return null;
    targetDoc = match;
  }

  const data = targetDoc.data() as FirestoreProductReview;
  if (data.productId !== productId || data.deletedAt) {
    return null;
  }

  const now = new Date().toISOString();
  await targetDoc.ref.update({ deletedAt: now, updatedAt: now });

  const remaining = await listFirestoreProductReviews(productId, 1000);
  const reviewCount = remaining.length;
  const ratingAvg =
    reviewCount > 0
      ? Number(
          (remaining.reduce((sum, r) => sum + Number(r.rating), 0) / reviewCount).toFixed(2)
        )
      : 0;

  return { ratingAvg, reviewCount };
}

export async function incrementFirestoreProductReviewHelpful(
  reviewId: string
): Promise<{ id: string; helpfulCount: number } | null> {
  const db = getFirestoreClient();
  const col = db.collection(REVIEWS_COLLECTION);

  let targetRef: FirebaseFirestore.DocumentReference | null = null;
  const direct = await col.doc(reviewId).get();
  if (direct.exists) {
    targetRef = direct.ref;
  } else {
    const byId = await col.where('id', '==', reviewId).limit(1).get();
    if (!byId.empty) {
      targetRef = byId.docs[0].ref;
    }
  }
  if (!targetRef) return null;

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(targetRef);
    if (!snap.exists) return null;
    const data = snap.data() as FirestoreProductReview;
    if (data.deletedAt) return null;
    const nextHelpful = (data.helpfulCount ?? 0) + 1;
    tx.update(targetRef, {
      helpfulCount: nextHelpful,
      updatedAt: new Date().toISOString(),
    });
    return { id: data.id ?? snap.id, helpfulCount: nextHelpful };
  });
}
