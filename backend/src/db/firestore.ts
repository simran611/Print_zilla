import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

interface FirebaseCredentialsConfig {
  projectId?: string;
  clientEmail?: string;
  privateKey?: string;
  serviceAccountJson?: string;
}

declare global {
  var __pzFirebaseApp: App | undefined;
  var __pzFirestore: Firestore | undefined;
}

function readFirebaseConfig(override?: FirebaseCredentialsConfig): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const rawJson = (
    override?.serviceAccountJson ??
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ??
    ''
  ).trim();

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const projectId = (parsed.project_id ?? parsed.projectId ?? '').trim();
      const clientEmail = (parsed.client_email ?? parsed.clientEmail ?? '').trim();
      const privateKey = (parsed.private_key ?? parsed.privateKey ?? '')
        .replace(/\\n/g, '\n')
        .trim();
      if (projectId && clientEmail && privateKey) {
        return { projectId, clientEmail, privateKey };
      }
    } catch {
      // fall through to individual env vars
    }
  }

  const projectId = (override?.projectId ?? process.env.FIREBASE_PROJECT_ID ?? '').trim();
  const clientEmail = (override?.clientEmail ?? process.env.FIREBASE_CLIENT_EMAIL ?? '').trim();
  const privateKey = (override?.privateKey ?? process.env.FIREBASE_PRIVATE_KEY ?? '')
    .replace(/\\n/g, '\n')
    .trim();

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  return { projectId, clientEmail, privateKey };
}

export function isFirestoreConfigured(override?: FirebaseCredentialsConfig): boolean {
  return readFirebaseConfig(override) !== null;
}

export function isFirestoreEnabledForEnv(env?: {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
}): boolean {
  if (!env) {
    return isFirestoreConfigured();
  }
  return isFirestoreConfigured({
    projectId: env.FIREBASE_PROJECT_ID ?? '',
    clientEmail: env.FIREBASE_CLIENT_EMAIL ?? '',
    privateKey: env.FIREBASE_PRIVATE_KEY ?? '',
    serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON ?? '',
  });
}

export function getFirestoreClient(override?: FirebaseCredentialsConfig): Firestore {
  if (globalThis.__pzFirestore) {
    return globalThis.__pzFirestore;
  }

  const creds = readFirebaseConfig(override);
  if (!creds) {
    throw new Error(
      'Cloud Firestore is not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.'
    );
  }

  const existing = getApps()[0];
  const app =
    existing ??
    globalThis.__pzFirebaseApp ??
    initializeApp({
      credential: cert({
        projectId: creds.projectId,
        clientEmail: creds.clientEmail,
        privateKey: creds.privateKey,
      }),
    });

  globalThis.__pzFirebaseApp = app;

  const db = getFirestore(app);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // settings() may only be called once per Firestore instance
  }
  globalThis.__pzFirestore = db;
  return db;
}

export async function checkFirestoreHealth(): Promise<{
  ok: boolean;
  configured: boolean;
  latencyMs: number;
  error?: string;
}> {
  if (!isFirestoreConfigured()) {
    return {
      ok: false,
      configured: false,
      latencyMs: 0,
      error: 'Firebase credentials not configured',
    };
  }
  const started = Date.now();
  try {
    const db = getFirestoreClient();
    await db.collection('support_chats').limit(1).get();
    return { ok: true, configured: true, latencyMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Unknown Firestore error',
    };
  }
}
