import { PrismaClient } from '@prisma/client';

declare global {
  var __pzPrisma: PrismaClient | undefined;
}

function normalizeServerlessDbUrl(databaseUrl?: string): string | undefined {
  if (!databaseUrl) return undefined;
  if (!process.env.VERCEL) return databaseUrl;
  try {
    const parsed = new URL(databaseUrl);
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '1');
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', '20');
    }
    if (!parsed.searchParams.has('connect_timeout')) {
      parsed.searchParams.set('connect_timeout', '15');
    }
    return parsed.toString();
  } catch {
    return databaseUrl;
  }
}

export function getPrismaClient(databaseUrl?: string): PrismaClient {
  if (!globalThis.__pzPrisma) {
    const effectiveUrl = normalizeServerlessDbUrl(databaseUrl);
    globalThis.__pzPrisma = new PrismaClient(
      effectiveUrl
        ? {
            datasources: {
              db: { url: effectiveUrl },
            },
          }
        : undefined
    );
  }
  return globalThis.__pzPrisma;
}

export async function checkDatabaseHealth(prisma: PrismaClient): Promise<{
  ok: boolean;
  latencyMs: number;
  error?: string;
}> {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message : 'Unknown database error',
    };
  }
}

export async function disconnectPrisma(): Promise<void> {
  if (globalThis.__pzPrisma) {
    await globalThis.__pzPrisma.$disconnect();
    globalThis.__pzPrisma = undefined;
  }
}
