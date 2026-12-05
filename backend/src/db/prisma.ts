import { PrismaClient } from '@prisma/client';

declare global {
  var __pzPrisma: PrismaClient | undefined;
}

export function getPrismaClient(databaseUrl?: string): PrismaClient {
  if (!globalThis.__pzPrisma) {
    globalThis.__pzPrisma = new PrismaClient(
      databaseUrl
        ? {
            datasources: {
              db: { url: databaseUrl },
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
