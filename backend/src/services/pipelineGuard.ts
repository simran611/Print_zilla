import net from 'node:net';
import type { MakerWorldDesignMetadata, MakerWorldPrintProfileSpec } from '../integrations/makerworld/types.js';
import type { AutoImagePolicy } from './licenseVerifier.js';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  return (
    normalized === '::1' ||
    normalized === '::' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    normalized.startsWith('fe80')
  );
}

/**
 * Validates that a remote URL uses http(s) without embedded credentials and does not
 * target localhost, link-local metadata endpoints, or RFC1918/private network ranges.
 */
export function isSafeExternalHttpUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }
  if (parsed.username || parsed.password) {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTNAMES.has(host)) {
    return false;
  }
  if (host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4 && isPrivateIpv4(host)) return false;
  if (ipVersion === 6 && isPrivateIpv6(host)) return false;

  return true;
}

/**
 * Strips HTML tags, scripts, control characters, and excess whitespace from imported text fields.
 */
export function sanitizePlainText(input: string | undefined | null, maxLen = 400): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function clampFinite(value: number | undefined, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, value));
}

function sanitizePrintProfile(
  profile: MakerWorldPrintProfileSpec,
  idx: number
): MakerWorldPrintProfileSpec | null {
  const profileId = sanitizePlainText(profile.profileId, 120) || `profile-${idx + 1}`;
  const title = sanitizePlainText(profile.title, 240) || `Standard Profile ${idx + 1}`;
  const filamentGrams = clampFinite(profile.estimatedFilamentGrams, 1, 25_000);
  const printMinutes = clampFinite(profile.estimatedPrintTimeMinutes, 1, 60_000);
  const plateCount = clampFinite(profile.plateCount, 1, 100);
  const nozzle = clampFinite(profile.nozzleDiameterMm, 0.1, 2.0);
  const layer = clampFinite(profile.layerHeightMm, 0.04, 1.2);
  const infill = clampFinite(profile.infillPercent, 0, 100);

  return {
    ...profile,
    profileId,
    title,
    printerModel: sanitizePlainText(profile.printerModel, 80) || undefined,
    nozzleDiameterMm: nozzle,
    layerHeightMm: layer,
    infillPercent: infill,
    plateCount: plateCount !== undefined ? Math.round(plateCount) : undefined,
    estimatedFilamentGrams: filamentGrams,
    estimatedPrintTimeMinutes: printMinutes !== undefined ? Math.round(printMinutes) : undefined,
    filamentColors: (profile.filamentColors ?? [])
      .map((c) => sanitizePlainText(c, 40))
      .filter(Boolean)
      .slice(0, 12),
    filamentTypes: (profile.filamentTypes ?? [])
      .map((t) => sanitizePlainText(t, 40))
      .filter(Boolean)
      .slice(0, 8),
  };
}

export type PipelineGuardResult =
  | { ok: true; model: MakerWorldDesignMetadata; guardNotes: string[] }
  | { ok: false; reason: string };

/**
 * Normalizes and validates raw MakerWorld metadata so malformed payloads, unsafe URLs,
 * XSS HTML, corrupt print metrics, or unprintable designs cannot harm the sync/pricing/store pipeline.
 */
const LOW_QUALITY_DUMMY_PATTERN =
  /\b(dummy[\s-]*13|bambu[\s-]*13|lucky[\s-]*13|mini[\s-]*13|blank[\s-]*man|kit[\s-]*card)\b/i;

export function sanitizeMakerWorldModelForPipeline(
  raw: MakerWorldDesignMetadata
): PipelineGuardResult {
  const modelId = sanitizePlainText(raw.makerworldModelId, 120);
  if (!modelId) {
    return { ok: false, reason: 'Missing or invalid makerworldModelId.' };
  }

  if (raw.isPrintable === false) {
    return {
      ok: false,
      reason: `Model ${modelId} is marked non-printable by source provider; skipped to protect print fulfillment pipeline.`,
    };
  }

  const rawTitleAndTags = `${raw.title ?? ''} ${(raw.tags ?? []).join(' ')}`;
  if (LOW_QUALITY_DUMMY_PATTERN.test(rawTitleAndTags)) {
    return {
      ok: false,
      reason: `Model ${modelId} excluded (low-detail dummy / kit-card figure blocked from studio catalog).`,
    };
  }

  const guardNotes: string[] = [];

  const title = sanitizePlainText(raw.title, 280) || `MakerWorld Design #${modelId}`;
  const creatorName = sanitizePlainText(raw.creatorName, 140) || 'MakerWorld Creator';
  const makerworldUrl = isSafeExternalHttpUrl(raw.makerworldUrl)
    ? raw.makerworldUrl.trim()
    : `https://makerworld.com/en/models/${encodeURIComponent(modelId)}`;
  if (!isSafeExternalHttpUrl(raw.makerworldUrl)) {
    guardNotes.push('Replaced invalid makerworldUrl with canonical MakerWorld model URL.');
  }

  const creatorUrl = isSafeExternalHttpUrl(raw.creatorUrl) ? raw.creatorUrl?.trim() : undefined;
  const licenseUrl = isSafeExternalHttpUrl(raw.licenseUrl) ? raw.licenseUrl?.trim() : undefined;

  const safeImageUrls = [...new Set(raw.imageUrls.filter((u) => isSafeExternalHttpUrl(u)))];
  const safeImageCandidates = (raw.imageCandidates ?? []).filter((c) =>
    isSafeExternalHttpUrl(c.url)
  );
  if (safeImageUrls.length < raw.imageUrls.length) {
    guardNotes.push('Filtered unsafe or private-network image URLs.');
  }

  const safeProfiles = (raw.printProfiles ?? [])
    .map((p, idx) => sanitizePrintProfile(p, idx))
    .filter((p): p is MakerWorldPrintProfileSpec => p !== null);

  return {
    ok: true,
    guardNotes,
    model: {
      ...raw,
      makerworldModelId: modelId,
      makerworldUrl,
      title,
      summary: sanitizePlainText(raw.summary, 600) || undefined,
      description: sanitizePlainText(raw.description, 4000) || undefined,
      creatorName,
      creatorUrl,
      categories: raw.categories.map((c) => sanitizePlainText(c, 80)).filter(Boolean).slice(0, 10),
      tags: raw.tags.map((t) => sanitizePlainText(t, 60)).filter(Boolean).slice(0, 20),
      imageUrls: safeImageUrls,
      imageCandidates: safeImageCandidates,
      licenseType: sanitizePlainText(raw.licenseType, 80) || 'UNKNOWN',
      licenseUrl,
      licenseNote: sanitizePlainText(raw.licenseNote, 500) || undefined,
      originalsCount: clampFinite(raw.originalsCount, 0, 10_000) ?? 0,
      downloadsCount: Math.round(clampFinite(raw.downloadsCount, 0, 100_000_000) ?? 0),
      likesCount: Math.round(clampFinite(raw.likesCount, 0, 100_000_000) ?? 0),
      printsCount: Math.round(clampFinite(raw.printsCount, 0, 100_000_000) ?? 0),
      ratingAvg: Number((clampFinite(raw.ratingAvg, 0, 5) ?? 4.8).toFixed(2)),
      printProfiles: safeProfiles,
    },
  };
}

/**
 * Selects safe image URLs to cache for a MakerWorld product: prefers original renders
 * (`isRealLifePhoto === false`), and when auto-publishing without manual verification,
 * falls back cleanly to safe gallery/cover images so products render without broken assets.
 */
export function selectPipelineImageUrls(params: {
  model: MakerWorldDesignMetadata;
  autoImagePolicy: AutoImagePolicy;
  selectedRenderUrls: string[];
  autoPublishAllImported: boolean;
}): string[] {
  const { model, autoImagePolicy, selectedRenderUrls, autoPublishAllImported } = params;

  if (selectedRenderUrls.length > 0) {
    return selectedRenderUrls.filter((u) => isSafeExternalHttpUrl(u));
  }

  if (autoImagePolicy === 'strict_manual' && !autoPublishAllImported) {
    return [];
  }

  const galleryFallback = (model.imageCandidates ?? [])
    .filter((c) => c.sourceScope !== 'print_profile' && isSafeExternalHttpUrl(c.url))
    .map((c) => c.url);

  if (galleryFallback.length > 0) {
    return [...new Set(galleryFallback)];
  }

  if (autoPublishAllImported) {
    return model.imageUrls.filter((u) => isSafeExternalHttpUrl(u));
  }

  return [];
}
