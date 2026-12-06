import 'dotenv/config';
import { loadEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import { createMakerWorldProvider } from '../src/integrations/makerworld/providerFactory.js';
import { runMakerWorldSync } from '../src/services/catalogSyncService.js';

function getArg(flag: string, fallback?: string): string | undefined {
  const prefix = `--${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

async function main() {
  const env = loadEnv();
  const prisma = getPrismaClient(env.DATABASE_URL);
  const provider = createMakerWorldProvider(env);

  const query = getArg('query', 'desk organizer')!;
  const limit = Number(getArg('limit', '5'));
  const pages = Number(getArg('pages', '1'));
  const licensesArg = getArg(
    'licenses',
    env.MAKERWORLD_AUTO_PUBLISH_ALL ? '' : 'CC0,BY,BY-SA'
  );
  const licenses = licensesArg ? licensesArg.split(',').map((s) => s.trim()).filter(Boolean) : undefined;

  console.log(
    `Starting MakerWorld sync via ${provider.providerName} | policy=${env.MAKERWORLD_AUTO_IMAGE_POLICY} | autoPublishAll=${env.MAKERWORLD_AUTO_PUBLISH_ALL} | query="${query}" | limit=${limit} | pages=${pages} | licenses=${licenses?.join(',') ?? 'ALL'}`
  );

  const summary = await runMakerWorldSync({
    prisma,
    provider,
    options: {
      query,
      limit,
      pages,
      licenses,
      fetchDetails: getArg('details') === 'true' ? true : env.SYNC_FETCH_DETAILS,
      cacheImages: true,
      autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
      allowOwnerApprovedMedia: env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA,
      autoPublishAllImported: env.MAKERWORLD_AUTO_PUBLISH_ALL,
    },
  });

  console.log('Sync complete:', JSON.stringify(summary, null, 2));
}

main()
  .catch((err) => {
    console.error('MakerWorld sync failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
