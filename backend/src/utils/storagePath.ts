import os from 'node:os';
import path from 'node:path';

/**
 * Uses the project `storage/` directory locally/in containers, and falls back
 * to `/tmp/printora-storage` on read-only serverless runtimes (e.g. Vercel).
 */
export function resolveStorageDir(...segments: string[]): string {
  const isServerless = Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  const baseDir = isServerless
    ? path.join(os.tmpdir(), 'printora-storage')
    : path.resolve(process.cwd(), 'storage');
  return path.join(baseDir, ...segments);
}
