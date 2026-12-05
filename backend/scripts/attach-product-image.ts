import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import {
  attachLicensedAssetImage,
  attachStudioPhotograph,
  verifyMakerWorldImageRights,
} from '../src/services/imageAcquisitionService.js';

function getFlag(name: string): string | undefined {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function main() {
  const env = loadEnv();
  const prisma = getPrismaClient(env.DATABASE_URL);

  const target = getFlag('target') ?? getFlag('model');
  const source = getFlag('source') ?? 'studio';
  const publishIfVerified = hasFlag('publish');

  if (!target) {
    throw new Error(
      'Missing --target=<productId|slug|makerworldModelId>. Example: npm run attach:image -- --target=2842943 --source=studio --file=./photo.jpg --note="Studio photo" --publish'
    );
  }

  if (source === 'studio') {
    const filePath = getFlag('file');
    if (!filePath) {
      throw new Error('--file=<path-to-image> is required for --source=studio');
    }
    const resolved = path.resolve(process.cwd(), filePath);
    const buffer = await fs.readFile(resolved);
    const result = await attachStudioPhotograph({
      prisma,
      target,
      buffer,
      fileName: path.basename(resolved),
      photographerNote: getFlag('note'),
      setPrimary: !hasFlag('gallery'),
      publishIfVerified,
    });
    console.log('Studio photograph attached:', JSON.stringify(result, null, 2));
    return;
  }

  if (source === 'makerworld') {
    const evidenceNote = getFlag('evidence') ?? getFlag('note') ?? '';
    const result = await verifyMakerWorldImageRights({
      prisma,
      target,
      imageId: getFlag('image-id'),
      independentPhotoVerification: true,
      evidenceNote,
      publishIfVerified,
    });
    console.log('MakerWorld image rights verified:', JSON.stringify(result, null, 2));
    return;
  }

  if (source === 'licensed') {
    const sourceUrl = getFlag('url');
    const licenseName = getFlag('license');
    const permissionEvidence = getFlag('evidence') ?? getFlag('note');
    if (!sourceUrl || !licenseName || !permissionEvidence) {
      throw new Error(
        '--url=<https://...>, --license="<license>", and --evidence="<proof>" are required for --source=licensed'
      );
    }
    const filePath = getFlag('file');
    const buffer = filePath
      ? await fs.readFile(path.resolve(process.cwd(), filePath))
      : undefined;

    const result = await attachLicensedAssetImage({
      prisma,
      target,
      sourceUrl,
      licenseName,
      permissionEvidence,
      buffer,
      setPrimary: !hasFlag('gallery'),
      publishIfVerified,
    });
    console.log('Licensed image attached:', JSON.stringify(result, null, 2));
    return;
  }

  throw new Error(`Unsupported --source="${source}". Use studio, makerworld, or licensed.`);
}

main()
  .catch((err) => {
    console.error('Image attachment failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
