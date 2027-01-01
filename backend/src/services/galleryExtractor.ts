import { isSafeExternalHttpUrl } from './pipelineGuard.js';

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function readUrlString(obj: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
}

function canonicalImageKey(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

/**
 * Extracts all unique, safe gallery image URLs from raw MakerWorld/FetchLayer payloads
 * (including `designExtension.design_pictures`, `images`, `gallery`, `pictures`, and cover).
 */
export function extractGalleryUrlsFromRawPayload(
  rawPayload: unknown,
  existingUrls: string[] = [],
  maxImages = 8
): string[] {
  const results: string[] = [];
  const seenKeys = new Set<string>();

  const pushUrl = (rawUrl: string | undefined | null) => {
    if (!rawUrl || !isSafeExternalHttpUrl(rawUrl)) return;
    const trimmed = rawUrl.trim();
    const key = canonicalImageKey(trimmed);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(trimmed);
  };

  for (const existing of existingUrls) {
    pushUrl(existing);
  }

  const root = asRecord(rawPayload);
  const model = asRecord(root.model);
  const design = asRecord(root.design);
  const designExt = asRecord(
    root.designExtension ?? model.designExtension ?? design.designExtension
  );

  const coverSources = [root, model, design];
  for (const src of coverSources) {
    pushUrl(
      readUrlString(
        src,
        'coverImage',
        'coverUrl',
        'cover',
        'thumbnail',
        'thumbnailUrl',
        'thumbUrl',
        'designCover',
        'previewImage',
        'picUrl'
      )
    );
  }

  const galleryArrays: unknown[] = [
    ...asArray(root.images),
    ...asArray(root.gallery),
    ...asArray(root.pictures),
    ...asArray(root.designPictures),
    ...asArray(root.design_pictures),
    ...asArray(root.thumbnails),
    ...asArray(model.images),
    ...asArray(model.gallery),
    ...asArray(model.pictures),
    ...asArray(model.designPictures),
    ...asArray(model.design_pictures),
    ...asArray(designExt.design_pictures),
    ...asArray(designExt.pictures),
  ];

  for (const entry of galleryArrays) {
    if (typeof entry === 'string') {
      pushUrl(entry);
      continue;
    }
    const rec = asRecord(entry);
    pushUrl(readUrlString(rec, 'url', 'imageUrl', 'src', 'picUrl', 'thumbnailUrl'));
  }

  return results.slice(0, maxImages);
}

/**
 * Best-effort 0-credit check of a public MakerWorld model SSR page (`__NEXT_DATA__`)
 * to retrieve extra gallery photos when upstream does not block direct fetches.
 */
export async function fetchPublicMakerWorldGallery(
  makerworldUrl: string,
  timeoutMs = 2_500
): Promise<string[]> {
  if (!isSafeExternalHttpUrl(makerworldUrl)) return [];
  try {
    const parsed = new URL(makerworldUrl);
    if (!parsed.hostname.toLowerCase().includes('makerworld.com')) return [];

    const res = await fetch(makerworldUrl, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'User-Agent': 'Mozilla/5.0 (compatible; PrintoraCatalogBot/1.0)',
      },
      redirect: 'follow',
    });
    if (!res.ok) return [];
    const html = await res.text();
    const match = html.match(
      /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
    );
    if (!match?.[1]) return [];
    const json = JSON.parse(match[1]) as unknown;
    const pageProps = asRecord(asRecord(asRecord(json).props).pageProps);
    const design = asRecord(pageProps.design ?? pageProps.model ?? pageProps);
    return extractGalleryUrlsFromRawPayload(design, [], 8);
  } catch {
    return [];
  }
}
