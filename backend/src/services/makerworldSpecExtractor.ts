import type { MakerWorldPrintProfileSpec } from '../integrations/makerworld/types.js';

export interface ExtractedDimensionSpecs {
  dimensionsText?: string;
  heightMm?: number;
}

export interface ExtractedFallbackPrintSpecs {
  estimatedFilamentGrams?: number;
  nozzleDiameterMm?: number;
  layerHeightMm?: number;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function toMm(value: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u === 'cm') return Math.round(value * 10 * 100) / 100;
  if (u.startsWith('in')) return Math.round(value * 25.4 * 100) / 100;
  return Math.round(value * 100) / 100;
}

function formatMm(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

/**
 * Extracts physical size dimensions and height (in mm) from MakerWorld profile objects
 * and clean model/profile description text.
 */
export function extractDimensionsAndHeight(
  textSources: Array<string | undefined | null>,
  rawProfile?: Record<string, unknown>
): ExtractedDimensionSpecs {
  if (rawProfile) {
    const rawH = rawProfile.heightMm ?? rawProfile.height;
    const rawW = rawProfile.widthMm ?? rawProfile.width;
    const rawD = rawProfile.depthMm ?? rawProfile.depth ?? rawProfile.lengthMm;
    const explicitDim =
      typeof rawProfile.dimensions === 'string'
        ? rawProfile.dimensions.trim()
        : typeof rawProfile.size === 'string'
        ? rawProfile.size.trim()
        : undefined;

    const parsedH = typeof rawH === 'number' ? rawH : typeof rawH === 'string' ? Number.parseFloat(rawH) : NaN;
    const parsedW = typeof rawW === 'number' ? rawW : typeof rawW === 'string' ? Number.parseFloat(rawW) : NaN;
    const parsedD = typeof rawD === 'number' ? rawD : typeof rawD === 'string' ? Number.parseFloat(rawD) : NaN;

    if (Number.isFinite(parsedW) && Number.isFinite(parsedD) && Number.isFinite(parsedH) && parsedH > 0) {
      return {
        dimensionsText: `${formatMm(parsedW)} × ${formatMm(parsedD)} × ${formatMm(parsedH)} mm`,
        heightMm: parsedH,
      };
    }
    if (explicitDim && explicitDim.length >= 3) {
      return {
        dimensionsText: explicitDim.slice(0, 150),
        heightMm: Number.isFinite(parsedH) && parsedH > 0 ? parsedH : undefined,
      };
    }
    if (Number.isFinite(parsedH) && parsedH > 0) {
      return {
        dimensionsText: `${formatMm(parsedH)} mm height`,
        heightMm: parsedH,
      };
    }
  }

  const combined = textSources.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).join(' | ');
  if (!combined) return {};

  // Match 3D dimensions like "120 x 80 x 75 mm" or "12x8x7.5cm"
  const boxMatch = combined.match(
    /\b(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|in(?:ch(?:es)?)?)\b/i
  );
  if (boxMatch) {
    const w = toMm(Number(boxMatch[1]), boxMatch[4]);
    const d = toMm(Number(boxMatch[2]), boxMatch[4]);
    const h = toMm(Number(boxMatch[3]), boxMatch[4]);
    if (w > 2 && d > 2 && h > 2 && h <= 2000) {
      return {
        dimensionsText: `${formatMm(w)} × ${formatMm(d)} × ${formatMm(h)} mm`,
        heightMm: h,
      };
    }
  }

  // Match explicit height like "7.5cm height", "height: 150mm", "18cm tall"
  const heightLabeled =
    combined.match(/\b(?:height|tall)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*(mm|cm|in(?:ch(?:es)?)?)\b/i) ??
    combined.match(/\b(\d+(?:\.\d+)?)\s*(mm|cm|in(?:ch(?:es)?)?)\s*(?:height|tall)\b/i);
  if (heightLabeled) {
    const h = toMm(Number(heightLabeled[1]), heightLabeled[2]);
    if (h >= 5 && h <= 2000) {
      return {
        dimensionsText: `${formatMm(h)} mm height`,
        heightMm: h,
      };
    }
  }

  // Match diameter / scale like "100mm diameter" or "10cm wide"
  const diaMatch = combined.match(/\b(\d+(?:\.\d+)?)\s*(mm|cm)\s*(diameter|dia|wide|width)\b/i);
  if (diaMatch && diaMatch[3]) {
    const val = toMm(Number(diaMatch[1]), diaMatch[2]);
    if (val >= 5 && val <= 2000) {
      return {
        dimensionsText: `${formatMm(val)} mm ${diaMatch[3].toLowerCase()}`,
      };
    }
  }

  return {};
}

/**
 * Extracts filament weight (grams), nozzle diameter (mm), and layer height (mm) from text when absent in JSON fields.
 */
export function extractWeightAndNozzleFromText(
  textSources: Array<string | undefined | null>
): ExtractedFallbackPrintSpecs {
  const combined = textSources.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).join(' | ');
  if (!combined) return {};

  let estimatedFilamentGrams: number | undefined;
  const weightMatch = combined.match(/\b(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)\b/i);
  if (weightMatch) {
    const val = Number(weightMatch[1]);
    if (Number.isFinite(val) && val >= 2 && val <= 5000) {
      estimatedFilamentGrams = Math.round(val * 100) / 100;
    }
  }

  let nozzleDiameterMm: number | undefined;
  const nozzleMatch = combined.match(/\b(0\.\d+)\s*mm\s*nozzle\b/i);
  if (nozzleMatch) {
    const val = Number(nozzleMatch[1]);
    if (Number.isFinite(val) && val >= 0.1 && val <= 2) {
      nozzleDiameterMm = val;
    }
  }

  let layerHeightMm: number | undefined;
  const layerMatch = combined.match(/\b(0\.\d+)\s*mm(?:\s*layer)?\b/i);
  if (layerMatch) {
    const val = Number(layerMatch[1]);
    if (Number.isFinite(val) && val >= 0.04 && val <= 1.0) {
      layerHeightMm = val;
    }
  }

  return {
    estimatedFilamentGrams,
    nozzleDiameterMm,
    layerHeightMm,
  };
}

/**
 * Re-reads MakerWorld rawPayload JSON already stored in PostgreSQL to recover
 * print profile specs, weight, nozzle, layer height, and size/height.
 */
export function extractSpecsFromStoredRawPayload(
  rawPayload: unknown,
  extraTexts: Array<string | undefined | null> = []
): {
  profiles: MakerWorldPrintProfileSpec[];
  dimensionsText?: string;
  heightMm?: number;
  nozzleDiameterMm?: number;
  layerHeightMm?: number;
  estimatedFilamentGrams?: number;
} {
  const raw = asRecord(rawPayload);
  const modelObj = asRecord(raw.model && typeof raw.model === 'object' ? raw.model : raw);
  const rawProfiles = asArray(modelObj.printProfiles);
  const desc = typeof modelObj.description === 'string' ? modelObj.description.replace(/<[^>]+>/g, ' ') : undefined;
  const title = typeof modelObj.title === 'string' ? modelObj.title : undefined;

  const profiles: MakerWorldPrintProfileSpec[] = rawProfiles.map((entry, idx) => {
    const p = asRecord(entry);
    const pTitle = typeof p.title === 'string' ? p.title : typeof p.name === 'string' ? p.name : `Print Profile ${idx + 1}`;
    const pDesc = typeof p.description === 'string' ? p.description.replace(/<[^>]+>/g, ' ') : undefined;
    const filamentListGrams = asArray(p.filaments).reduce<number>((sum, item) => {
      const rec = asRecord(item);
      const g = Number(rec.usedGrams ?? rec.grams ?? 0);
      return sum + (Number.isFinite(g) ? g : 0);
    }, 0);
    const directG = Number(p.filamentGrams ?? p.estimatedFilamentGrams ?? p.weightGrams ?? p.weight ?? p.usedG ?? 0);
    const rawTimeSec = Number(p.predictionSeconds ?? p.printTimeSeconds ?? 0);
    const directMin = Number(p.estimatedPrintTimeMinutes ?? p.printTimeMinutes ?? p.printTime ?? 0);
    const textFallback = extractWeightAndNozzleFromText([pTitle, pDesc]);
    const dimSpecs = extractDimensionsAndHeight([pTitle, pDesc, title, desc], p);
    const nozzleRaw = Number(p.nozzleDiameterMm ?? p.nozzleDiameter ?? textFallback.nozzleDiameterMm ?? 0);
    const layerRaw = Number(p.layerHeightMm ?? p.layerHeight ?? textFallback.layerHeightMm ?? 0);

    return {
      profileId: String(p.profileId ?? p.id ?? `profile-${idx + 1}`),
      title: pTitle,
      printerModel: typeof p.printerModel === 'string' ? p.printerModel : undefined,
      nozzleDiameterMm: Number.isFinite(nozzleRaw) && nozzleRaw > 0 ? nozzleRaw : undefined,
      layerHeightMm: Number.isFinite(layerRaw) && layerRaw > 0 ? layerRaw : undefined,
      plateCount: Number(p.plateCount ?? p.plates ?? 1) || 1,
      estimatedFilamentGrams:
        (Number.isFinite(directG) && directG > 0 ? directG : undefined) ??
        (filamentListGrams > 0 ? filamentListGrams : undefined) ??
        textFallback.estimatedFilamentGrams,
      estimatedPrintTimeMinutes:
        (Number.isFinite(directMin) && directMin > 0 ? directMin : undefined) ??
        (Number.isFinite(rawTimeSec) && rawTimeSec > 0 ? Math.round(rawTimeSec / 60) : undefined),
      needsAms: Boolean(p.needsAms),
      filamentColors: asArray(p.filamentColors ?? p.colors ?? p.filaments)
        .map((c) => (typeof c === 'string' ? c : typeof asRecord(c).color === 'string' ? String(asRecord(c).color) : undefined))
        .filter((c): c is string => Boolean(c)),
      filamentTypes: [
        ...new Set(
          asArray(p.filaments)
            .map((item) => asRecord(item).type ?? asRecord(item).material)
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        ),
      ],
      isDefault: Boolean(p.isDefault),
      isOfficial: Boolean(p.isOfficial),
      printCount: Number(p.printCount ?? 0) || undefined,
      downloadCount: Number(p.downloadCount ?? 0) || undefined,
      ratingScore: Number(p.ratingScore ?? p.rating ?? 0) || undefined,
      dimensionsText: dimSpecs.dimensionsText,
      heightMm: dimSpecs.heightMm,
    };
  });

  const allTextFallback = extractWeightAndNozzleFromText([...extraTexts, title, desc]);
  const allDimSpecs = extractDimensionsAndHeight([...extraTexts, title, desc, ...profiles.map((p) => p.title)]);
  const firstWithSpecs = profiles.find((p) => p.estimatedFilamentGrams) ?? profiles[0];

  return {
    profiles,
    dimensionsText: firstWithSpecs?.dimensionsText ?? allDimSpecs.dimensionsText,
    heightMm: firstWithSpecs?.heightMm ?? allDimSpecs.heightMm,
    nozzleDiameterMm: firstWithSpecs?.nozzleDiameterMm ?? allTextFallback.nozzleDiameterMm,
    layerHeightMm: firstWithSpecs?.layerHeightMm ?? allTextFallback.layerHeightMm,
    estimatedFilamentGrams: firstWithSpecs?.estimatedFilamentGrams ?? allTextFallback.estimatedFilamentGrams,
  };
}
