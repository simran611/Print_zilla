import type { MediaRightsStatus } from '@prisma/client';
import type {
  CommercialLicenseStatus,
  MakerWorldDesignMetadata,
  MakerWorldImageCandidate,
} from '../integrations/makerworld/types.js';

export type AutoImagePolicy = 'renders_only' | 'strict_manual';

export interface ImagePolicyEvaluation {
  policy: AutoImagePolicy;
  totalCandidates: number;
  selectedRenderUrls: string[];
  rejectedCandidatesCount: number;
  imageRightsStatus: MediaRightsStatus;
  imageRightsReason: string;
}

export interface LicenseVerificationResult {
  status: CommercialLicenseStatus;
  allowsCommercial: boolean;
  shouldAutoPublishCommercial: boolean;
  imageRightsStatus: MediaRightsStatus;
  descriptionRightsStatus: MediaRightsStatus;
  imagePolicy: ImagePolicyEvaluation;
  attributionRequired: boolean;
  isPublicDomainCc0: boolean;
  normalizedLicense: string;
  canonicalLicenseName: string | null;
  licenseDeedUrl: string | null;
  mediaRightsNote: string;
  evidence: {
    rawLicense: string;
    normalizedLicense: string;
    canonicalLicenseName: string | null;
    licenseDeedUrl: string | null;
    isExclusiveProgram: boolean;
    allowsRemixing: boolean | null;
    originalsCount: number;
    hasContest: boolean;
    licenseNote: string | null;
    trademarkMatches: string[];
    imageRightsStatus: MediaRightsStatus;
    descriptionRightsStatus: MediaRightsStatus;
    imagePolicy: ImagePolicyEvaluation;
    evaluatedAt: string;
    reason: string;
  };
}

/**
 * Only non-ShareAlike permissive commercial licenses are eligible for automated
 * commercial clearance when no remix, contest, licenseNote, or IP blockers exist.
 * BY-SA variants are intentionally excluded and held as UNCERTAIN until ShareAlike
 * compliance is assessed.
 */
const VERIFIED_COMMERCIAL_LICENSES = new Set([
  'CC0',
  'CC0 1.0',
  'CC0 1.0 UNIVERSAL',
  'PUBLIC DOMAIN',
  'BY',
  'CC BY',
  'CC-BY',
  'CC BY 4.0',
  'CC-BY 4.0',
  'BY 4.0',
  'CC BY 3.0',
]);

const CC0_LICENSES = new Set([
  'CC0',
  'CC0 1.0',
  'CC0 1.0 UNIVERSAL',
  'PUBLIC DOMAIN',
]);

const SHARE_ALIKE_LICENSES = new Set([
  'BY-SA',
  'CC BY-SA',
  'CC-BY-SA',
  'CC BY-SA 4.0',
  'BY-SA 4.0',
  'CC BY-SA 3.0',
]);

const PROHIBITED_NON_COMMERCIAL_LICENSES = new Set([
  'BY-NC',
  'CC BY-NC',
  'CC-BY-NC',
  'CC BY-NC 4.0',
  'BY-NC-SA',
  'CC BY-NC-SA',
  'CC-BY-NC-SA',
  'CC BY-NC-SA 4.0',
  'BY-NC-ND',
  'CC BY-NC-ND',
  'CC-BY-NC-ND',
  'CC BY-NC-ND 4.0',
  'STANDARD DIGITAL FILE LICENSE',
  'MAKERWORLD STANDARD DIGITAL FILE LICENSE',
  'PERSONAL USE',
  'PERSONAL USE ONLY',
]);

const NO_DERIVATIVES_LICENSES = new Set([
  'BY-ND',
  'CC BY-ND',
  'CC-BY-ND',
  'CC BY-ND 4.0',
]);

/**
 * Assign canonical full name and deed URL ONLY when explicitly present in
 * verified source data (never infer version 4.0 or 1.0 from shorthand like "BY" or "CC0").
 */
function resolveExplicitCanonicalLicense(
  normalized: string,
  explicitSourceUrl?: string
): { canonicalLicenseName: string | null; licenseDeedUrl: string | null } {
  const safeUrl =
    explicitSourceUrl && /^https?:\/\//i.test(explicitSourceUrl.trim())
      ? explicitSourceUrl.trim()
      : null;

  if (normalized === 'CC0 1.0' || normalized === 'CC0 1.0 UNIVERSAL') {
    return {
      canonicalLicenseName: 'CC0 1.0 Universal (Public Domain Dedication)',
      licenseDeedUrl: safeUrl ?? 'https://creativecommons.org/publicdomain/zero/1.0/',
    };
  }
  if (normalized === 'CC BY 4.0' || normalized === 'CC-BY 4.0' || normalized === 'BY 4.0') {
    return {
      canonicalLicenseName: 'Creative Commons Attribution 4.0 International (CC BY 4.0)',
      licenseDeedUrl: safeUrl ?? 'https://creativecommons.org/licenses/by/4.0/',
    };
  }
  if (normalized === 'CC BY 3.0') {
    return {
      canonicalLicenseName: 'Creative Commons Attribution 3.0 Unported (CC BY 3.0)',
      licenseDeedUrl: safeUrl ?? 'https://creativecommons.org/licenses/by/3.0/',
    };
  }
  if (safeUrl) {
    return {
      canonicalLicenseName: null,
      licenseDeedUrl: safeUrl,
    };
  }

  return {
    canonicalLicenseName: null,
    licenseDeedUrl: null,
  };
}

const NOTE_PROHIBITION_PATTERNS = [
  'non-commercial',
  'noncommercial',
  'non commercial',
  'personal use',
  'not for resale',
  'no commercial',
  'not for commercial',
  'private use only',
];

const TRADEMARK_REVIEW_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'pokemon', regex: /\bpok[eé]mon\b/i },
  { label: 'pikachu', regex: /\bpikachu\b/i },
  { label: 'marvel', regex: /\bmarvel\b/i },
  { label: 'spider-man', regex: /\bspider[- ]?man\b/i },
  { label: 'iron man', regex: /\biron[- ]?man\b/i },
  { label: 'batman', regex: /\bbatman\b/i },
  { label: 'superman', regex: /\bsuperman\b/i },
  { label: 'disney', regex: /\bdisney\b/i },
  { label: 'mickey mouse', regex: /\bmickey(?:\s+mouse)?\b/i },
  { label: 'star wars', regex: /\bstar\s*wars\b/i },
  { label: 'darth vader', regex: /\bdarth\s*vader\b/i },
  { label: 'mandalorian', regex: /\bmandalorian\b/i },
  { label: 'baby yoda', regex: /\bbaby\s*yoda\b|\bgrogu\b/i },
  { label: 'harry potter', regex: /\bharry\s*potter\b/i },
  { label: 'hogwarts', regex: /\bhogwarts\b/i },
  { label: 'nintendo', regex: /\bnintendo\b/i },
  { label: 'mario', regex: /\bsuper\s+mario\b|\bmario\b/i },
  { label: 'zelda', regex: /\bzelda\b|\btriforce\b/i },
  { label: 'lego', regex: /\blego\b/i },
  { label: 'warhammer', regex: /\bwarhammer\b|\b40k\b/i },
  { label: 'gundam', regex: /\bgundam\b|\bgunpla\b/i },
  { label: 'sanrio', regex: /\bsanrio\b|\bhello\s*kitty\b/i },
  { label: 'minecraft', regex: /\bminecraft\b/i },
  { label: 'fortnite', regex: /\bfortnite\b/i },
  { label: 'nike', regex: /\bnike\b/i },
  { label: 'adidas', regex: /\badidas\b/i },
  { label: 'apple', regex: /\biphone\b|\bmacbook\b|\bairpods\b|\bapple\s+watch\b|\bapple\s+logo\b/i },
  { label: 'rolex', regex: /\brolex\b/i },
  { label: 'bmw', regex: /\bbmw\b/i },
  { label: 'porsche', regex: /\bporsche\b/i },
  { label: 'ferrari', regex: /\bferrari\b/i },
  { label: 'mercedes', regex: /\bmercedes\b/i },
  { label: 'audi', regex: /\baudi\b/i },
  { label: 'lamborghini', regex: /\blamborghini\b/i },
  { label: 'playstation', regex: /\bplaystation\b|\bps5\b|\bps4\b/i },
  { label: 'xbox', regex: /\bxbox\b/i },
  { label: 'coca-cola', regex: /\bcoca[- ]?cola\b/i },
  { label: 'dungeons & dragons', regex: /\bdungeons\s*(?:&|and)\s*dragons\b|\bd&d\b|\bdnd\b/i },
  { label: 'power tools', regex: /\bmakita\b|\bdewalt\b|\bmilwaukee\b|\bdyson\b/i },
];

export function evaluateImagePolicy(
  model: MakerWorldDesignMetadata,
  policy: AutoImagePolicy = 'renders_only',
  allowOwnerApprovedMedia = false
): ImagePolicyEvaluation {
  const candidates: MakerWorldImageCandidate[] =
    model.imageCandidates && model.imageCandidates.length > 0
      ? model.imageCandidates
      : model.imageUrls.map((url) => ({
          url,
          sourceScope: 'model_gallery',
          isRealLifePhoto: null,
        }));

  if (model.imageRightsVerified) {
    const selected =
      policy === 'renders_only'
        ? candidates
            .filter(
              (c) =>
                (c.sourceScope === 'model_cover' || c.sourceScope === 'model_gallery') &&
                c.isRealLifePhoto === false
            )
            .map((c) => c.url)
        : candidates.map((c) => c.url);

    return {
      policy,
      totalCandidates: candidates.length,
      selectedRenderUrls: selected.length > 0 ? selected : model.imageUrls,
      rejectedCandidatesCount: Math.max(0, candidates.length - (selected.length || model.imageUrls.length)),
      imageRightsStatus: 'VERIFIED',
      imageRightsReason: 'Image reuse permissions explicitly verified for commercial display.',
    };
  }

  if (policy === 'strict_manual') {
    return {
      policy,
      totalCandidates: candidates.length,
      selectedRenderUrls: [],
      rejectedCandidatesCount: candidates.length,
      imageRightsStatus: 'PENDING_REVIEW',
      imageRightsReason:
        'Policy strict_manual requires manual studio upload or explicit image rights clearance.',
    };
  }

  const eligibleRenders = candidates.filter(
    (c) =>
      (c.sourceScope === 'model_cover' || c.sourceScope === 'model_gallery') &&
      c.isRealLifePhoto === false
  );

  const selectedRenderUrls = eligibleRenders.map((c) => c.url);
  const rejectedCandidatesCount = candidates.length - eligibleRenders.length;

  const allHaveExplicitPerImageLicense =
    eligibleRenders.length > 0 &&
    eligibleRenders.every((c) => {
      const lic = (c.explicitImageLicense ?? '').toUpperCase().replace(/_/g, '-').trim();
      return Boolean(lic) && VERIFIED_COMMERCIAL_LICENSES.has(lic);
    });

  if (allHaveExplicitPerImageLicense) {
    return {
      policy,
      totalCandidates: candidates.length,
      selectedRenderUrls,
      rejectedCandidatesCount,
      imageRightsStatus: 'VERIFIED',
      imageRightsReason: `Selected ${eligibleRenders.length} original-author render(s) (isRealLifePhoto=false) with explicit verified image license metadata.`,
    };
  }

  if (allowOwnerApprovedMedia && eligibleRenders.length > 0) {
    return {
      policy,
      totalCandidates: candidates.length,
      selectedRenderUrls,
      rejectedCandidatesCount,
      imageRightsStatus: 'OWNER_APPROVED',
      imageRightsReason: `Store owner authorized displaying ${eligibleRenders.length} original-author render(s) (isRealLifePhoto=false; excluded ${rejectedCandidatesCount} real-life/profile images) under the model's MakerWorld upload terms; no separate copyright certificate asserted.`,
    };
  }

  return {
    policy,
    totalCandidates: candidates.length,
    selectedRenderUrls,
    rejectedCandidatesCount,
    imageRightsStatus: 'PENDING_REVIEW',
    imageRightsReason:
      eligibleRenders.length > 0
        ? `Filtered ${eligibleRenders.length} render(s) with isRealLifePhoto=false (rejected ${rejectedCandidatesCount} real-life/unclassified/profile images), but isRealLifePhoto=false is a visual classification and not proof of copyright ownership or explicit separate image reuse permission; kept imageRightsStatus=PENDING_REVIEW.`
        : `No eligible original-author renders with isRealLifePhoto=false found (${rejectedCandidatesCount} excluded); kept imageRightsStatus=PENDING_REVIEW.`,
  };
}

export function verifyCommercialLicense(
  model: MakerWorldDesignMetadata,
  options: { autoImagePolicy?: AutoImagePolicy; allowOwnerApprovedMedia?: boolean } = {}
): LicenseVerificationResult {
  const autoImagePolicy = options.autoImagePolicy ?? 'renders_only';
  const allowOwnerApprovedMedia = Boolean(options.allowOwnerApprovedMedia);
  const rawLicense = (model.licenseType || 'UNKNOWN').trim();
  const normalized = rawLicense.toUpperCase().replace(/_/g, '-').replace(/\s+/g, ' ');
  const licenseNote = model.licenseNote?.trim() ? model.licenseNote.trim() : null;
  const noteLower = (licenseNote ?? '').toLowerCase();
  const originalsCount = model.originalsCount ?? 0;
  const hasContest = Boolean(model.hasContest);

  const haystack = [
    model.title,
    model.summary ?? '',
    model.description ?? '',
    model.categories.join(' '),
    model.tags.join(' '),
    model.creatorName,
  ].join(' ');

  const trademarkMatches = TRADEMARK_REVIEW_PATTERNS.filter((p) =>
    p.regex.test(haystack)
  ).map((p) => p.label);

  const isPublicDomainCc0 = CC0_LICENSES.has(normalized);
  const attributionRequired = !isPublicDomainCc0;

  const imagePolicy = evaluateImagePolicy(model, autoImagePolicy, allowOwnerApprovedMedia);
  const imageRightsStatus = imagePolicy.imageRightsStatus;
  const descriptionRightsStatus: MediaRightsStatus = model.descriptionRightsVerified
    ? 'VERIFIED'
    : 'PENDING_REVIEW';

  const { canonicalLicenseName, licenseDeedUrl } = resolveExplicitCanonicalLicense(
    normalized,
    model.licenseUrl
  );

  const mediaRightsNote = attributionRequired
    ? `Model licensed as ${rawLicense} by ${model.creatorName} (${model.makerworldUrl}). ${imagePolicy.imageRightsReason}`
    : `Model marked ${rawLicense} by ${model.creatorName} (${model.makerworldUrl}). ${imagePolicy.imageRightsReason}`;

  const baseEvidence = {
    rawLicense,
    normalizedLicense: normalized,
    canonicalLicenseName,
    licenseDeedUrl,
    isExclusiveProgram: model.isExclusiveProgram,
    allowsRemixing: model.allowsRemixing ?? null,
    originalsCount,
    hasContest,
    licenseNote,
    trademarkMatches,
    imageRightsStatus,
    descriptionRightsStatus,
    imagePolicy,
    evaluatedAt: new Date().toISOString(),
  };

  if (model.isExclusiveProgram) {
    return {
      status: 'PROHIBITED',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired,
      isPublicDomainCc0,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: 'Model belongs to MakerWorld Exclusive / paid member program.',
      },
    };
  }

  if (
    PROHIBITED_NON_COMMERCIAL_LICENSES.has(normalized) ||
    normalized.includes('-NC') ||
    NOTE_PROHIBITION_PATTERNS.some((pat) => noteLower.includes(pat))
  ) {
    return {
      status: 'PROHIBITED',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired,
      isPublicDomainCc0,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: `License "${rawLicense}" or license note prohibits commercial physical sales.`,
      },
    };
  }

  if (licenseNote !== null) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired,
      isPublicDomainCc0,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: 'Model carries a non-empty custom license note; held for manual legal review.',
      },
    };
  }

  if (originalsCount > 0) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired,
      isPublicDomainCc0,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: `Model is a remix referencing ${originalsCount} upstream original(s); upstream licensing must be verified before commercial approval.`,
      },
    };
  }

  if (hasContest) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired,
      isPublicDomainCc0,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: 'Model is associated with a MakerWorld contest; contest terms and exclusivity must be verified manually.',
      },
    };
  }

  if (NO_DERIVATIVES_LICENSES.has(normalized)) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired: true,
      isPublicDomainCc0: false,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: `License "${rawLicense}" forbids derivative/customized versions; held for manual owner review.`,
      },
    };
  }

  if (SHARE_ALIKE_LICENSES.has(normalized)) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired: true,
      isPublicDomainCc0: false,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: `ShareAlike license "${rawLicense}" requires manual ShareAlike compliance assessment before commercial approval.`,
      },
    };
  }

  if (!VERIFIED_COMMERCIAL_LICENSES.has(normalized)) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired: true,
      isPublicDomainCc0: false,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: `Unrecognized, missing, or unverified license "${rawLicense}"; excluded from auto-publishing.`,
      },
    };
  }

  if (trademarkMatches.length > 0) {
    return {
      status: 'UNCERTAIN',
      allowsCommercial: false,
      shouldAutoPublishCommercial: false,
      imageRightsStatus,
      descriptionRightsStatus,
      imagePolicy,
      attributionRequired,
      isPublicDomainCc0,
      normalizedLicense: normalized,
      canonicalLicenseName,
      licenseDeedUrl,
      mediaRightsNote,
      evidence: {
        ...baseEvidence,
        reason: `Potential third-party IP/trademark keywords detected (${trademarkMatches.join(', ')}); held for manual review.`,
      },
    };
  }

  const verifiedReason = isPublicDomainCc0
    ? `License "${rawLicense}" is a public domain dedication permitting commercial distribution without mandatory attribution; no exclusive, remix, contest, or trademark blockers detected.`
    : `License "${rawLicense}" permits commercial distribution with required attribution; no exclusive, remix, contest, or trademark blockers detected.`;

  return {
    status: 'VERIFIED',
    allowsCommercial: true,
    shouldAutoPublishCommercial: true,
    imageRightsStatus,
    descriptionRightsStatus,
    imagePolicy,
    attributionRequired,
    isPublicDomainCc0,
    normalizedLicense: normalized,
    canonicalLicenseName,
    licenseDeedUrl,
    mediaRightsNote,
    evidence: {
      ...baseEvidence,
      reason: verifiedReason,
    },
  };
}
