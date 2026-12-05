import type {
  MakerWorldDesignMetadata,
  MakerWorldPrintProfileSpec,
} from '../integrations/makerworld/types.js';

export type ProfileClassification =
  | 'STANDARD_COMPLETE'
  | 'COMPACT_VARIANT'
  | 'SCALE_VARIANT'
  | 'INCOMPLETE_PART';

export interface EvaluatedProfile {
  profile: MakerWorldPrintProfileSpec;
  classification: ProfileClassification;
  hasCompleteSpecs: boolean;
  score: number;
  exclusionReason?: string;
}

export interface ProfileSelectionResult {
  primaryProfile?: MakerWorldPrintProfileSpec;
  primaryClassification?: ProfileClassification;
  validCustomerProfiles: EvaluatedProfile[];
  excludedProfiles: EvaluatedProfile[];
  suspiciousSpecNote?: string;
}

export interface MaterialResolutionResult {
  baseMaterial: string;
  compatibleMaterials: string[];
  materialCostMultiplier: number;
}

const INCOMPLETE_PROFILE_REGEX =
  /\b(base\s*only|test\s*prints?|calibration|swatch|part\s*only|lid\s*only|mount\s*only|bracket\s*only|sample\s*only|stand\s*only|pause\s*(?:between|at)\s*layer\s*\d+|assist\s*in\s*picking)\b/i;

const LARGE_SCALE_VARIANT_REGEX = /\b(jumbo|mega|giant|xxl|xl|200%|220%|250%|300%|oversized)\b/i;
const COMPACT_VARIANT_REGEX = /\b(mini|miniature|tiny|micro|50%)\b/i;

const FUNCTIONAL_CATEGORY_SLUGS = new Set([
  'desk-accessories',
  'organizers-storage',
  'tools',
  'phone-tech',
]);

const FUNCTIONAL_FIT_KEYWORDS_REGEX =
  /\b(drawer|divider|tray|keyboard|organizer|organiser|mount|bracket|clamp|adapter|hinge|rack|holder|cable|hook|shelf|bin|insert|dock|enclosure|case)\b/i;

export function classifyProfile(profile: MakerWorldPrintProfileSpec): EvaluatedProfile {
  const hasCompleteSpecs =
    typeof profile.estimatedFilamentGrams === 'number' &&
    Number.isFinite(profile.estimatedFilamentGrams) &&
    profile.estimatedFilamentGrams > 0 &&
    typeof profile.estimatedPrintTimeMinutes === 'number' &&
    Number.isFinite(profile.estimatedPrintTimeMinutes) &&
    profile.estimatedPrintTimeMinutes > 0;

  const title = profile.title || '';

  if (INCOMPLETE_PROFILE_REGEX.test(title)) {
    return {
      profile,
      classification: 'INCOMPLETE_PART',
      hasCompleteSpecs,
      score: -1000,
      exclusionReason: `Excluded incomplete/test profile "${title}".`,
    };
  }

  if (!hasCompleteSpecs) {
    return {
      profile,
      classification: 'INCOMPLETE_PART',
      hasCompleteSpecs: false,
      score: -500,
      exclusionReason: `Excluded profile "${title}" due to missing filament weight or print duration telemetry.`,
    };
  }

  let classification: ProfileClassification = 'STANDARD_COMPLETE';
  let score = 100;

  if (LARGE_SCALE_VARIANT_REGEX.test(title)) {
    classification = 'SCALE_VARIANT';
    score = 40;
  } else if (COMPACT_VARIANT_REGEX.test(title)) {
    classification = 'COMPACT_VARIANT';
    score = 60;
  }

  if (profile.isDefault) score += 35;
  if (profile.isOfficial) score += 25;
  if (/\bstandard\b/i.test(title)) score += 20;
  if ((profile.printCount ?? 0) > 0) {
    score += Math.min(20, Math.log10((profile.printCount ?? 0) + 1) * 5);
  }
  if ((profile.ratingScore ?? 0) >= 4.5) score += 5;

  return {
    profile,
    classification,
    hasCompleteSpecs: true,
    score,
  };
}

/**
 * Selects the default customer-ready print profile while preserving legitimate scale/edition
 * profiles (e.g. Jumbo, Split/Full variants) and filtering out Base Only / Test Print profiles.
 */
export function selectPrimaryAndVariantProfiles(
  profiles: MakerWorldPrintProfileSpec[],
  categorySlug: string
): ProfileSelectionResult {
  const evaluated = profiles.map(classifyProfile);
  const validCustomerProfiles = evaluated
    .filter((e) => e.classification !== 'INCOMPLETE_PART' && e.hasCompleteSpecs)
    .sort((a, b) => b.score - a.score);

  const excludedProfiles = evaluated.filter(
    (e) => e.classification === 'INCOMPLETE_PART' || !e.hasCompleteSpecs
  );

  const primary = validCustomerProfiles[0];
  let suspiciousSpecNote: string | undefined;

  if (
    primary &&
    categorySlug === 'lamps-lighting' &&
    (primary.profile.estimatedFilamentGrams ?? 0) < 25
  ) {
    suspiciousSpecNote = `Primary profile "${primary.profile.title}" reports only ${primary.profile.estimatedFilamentGrams}g filament for a lamp category; verify full shade/body plate weight before publishing.`;
  }

  return {
    primaryProfile: primary?.profile,
    primaryClassification: primary?.classification,
    validCustomerProfiles,
    excludedProfiles,
    suspiciousSpecNote,
  };
}

/**
 * Extracts real filament types from selected/valid MakerWorld profiles instead
 * of assigning PLA+ blindly across every design.
 */
export function resolveMaterialsFromProfiles(
  primaryProfile: MakerWorldPrintProfileSpec | undefined,
  validProfiles: EvaluatedProfile[],
  categorySlug: string
): MaterialResolutionResult {
  const primaryTypes = primaryProfile?.filamentTypes ?? [];
  const allTypes = [
    ...new Set([
      ...primaryTypes,
      ...validProfiles.flatMap((v) => v.profile.filamentTypes ?? []),
    ]),
  ];

  const normalizedPrimary = primaryTypes.map((t) => t.toUpperCase());
  const normalizedAll = allTypes.map((t) => t.toUpperCase());

  if (normalizedAll.length === 0) {
    if (categorySlug === 'miniatures') {
      return {
        baseMaterial: 'Tough Resin',
        compatibleMaterials: ['Tough Resin'],
        materialCostMultiplier: 1.5,
      };
    }
    return {
      baseMaterial: 'PLA+',
      compatibleMaterials: ['PLA+'],
      materialCostMultiplier: 1.0,
    };
  }

  if (normalizedPrimary.length === 1 && normalizedPrimary[0].includes('TPU')) {
    return {
      baseMaterial: 'Flexible TPU',
      compatibleMaterials: allTypes,
      materialCostMultiplier: 1.45,
    };
  }

  if (normalizedPrimary.some((t) => t.includes('PETG')) && !normalizedPrimary.includes('PLA')) {
    return {
      baseMaterial: 'PETG Translucent',
      compatibleMaterials: allTypes,
      materialCostMultiplier: 1.15,
    };
  }

  if (
    normalizedPrimary.some((t) => t.includes('ABS') || t.includes('ASA')) &&
    !normalizedPrimary.includes('PLA')
  ) {
    return {
      baseMaterial: 'ABS / ASA',
      compatibleMaterials: allTypes,
      materialCostMultiplier: 1.25,
    };
  }

  // Multi-material (e.g. TPU + PLA) or standard PLA
  const hasTpuMix = normalizedPrimary.some((t) => t.includes('TPU'));
  return {
    baseMaterial: 'PLA+',
    compatibleMaterials: allTypes.map((t) => (t.toUpperCase() === 'PLA' ? 'PLA+' : t)),
    materialCostMultiplier: hasTpuMix ? 1.1 : 1.0,
  };
}

/**
 * Identifies functional-fit mechanical parts/organizers so they do not receive
 * arbitrary scaled Small (0.85x) / Large (1.35x) variants that break physical fit.
 */
export function detectFunctionalFitModel(
  model: MakerWorldDesignMetadata,
  categorySlug: string
): boolean {
  if (FUNCTIONAL_CATEGORY_SLUGS.has(categorySlug)) {
    return true;
  }
  const text = `${model.title} ${model.categories.join(' ')} ${model.tags.join(' ')}`;
  return FUNCTIONAL_FIT_KEYWORDS_REGEX.test(text);
}
