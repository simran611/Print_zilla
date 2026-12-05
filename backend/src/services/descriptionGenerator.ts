import type { MakerWorldDesignMetadata, MakerWorldPrintProfileSpec } from '../integrations/makerworld/types.js';

export interface GeneratedProductDescription {
  shortDescription: string;
  description: string;
  descriptionSource: 'GENERATED_ORIGINAL' | 'VERIFIED_SOURCE';
}

function cleanDescriptorList(values: string[], maxItems = 4): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const cleaned = val
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (cleaned.length < 3 || cleaned.length > 28 || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Generates original, factual Print Zilla storefront copy from structured specs
 * and category metadata without copying creator HTML prose unless text reuse
 * rights have been independently verified.
 */
export function buildProductDescription(params: {
  model: MakerWorldDesignMetadata;
  categoryName: string;
  baseMaterial: string;
  primaryProfile?: MakerWorldPrintProfileSpec;
  descriptionRightsVerified: boolean;
  attributionRequired: boolean;
}): GeneratedProductDescription {
  const {
    model,
    categoryName,
    baseMaterial,
    primaryProfile,
    descriptionRightsVerified,
    attributionRequired,
  } = params;

  if (descriptionRightsVerified && model.description && model.description.trim().length >= 30) {
    const full = model.description.trim();
    const short = (model.summary ?? full).slice(0, 200).trim();
    return {
      shortDescription: short,
      description: full,
      descriptionSource: 'VERIFIED_SOURCE',
    };
  }

  const filamentG =
    typeof primaryProfile?.estimatedFilamentGrams === 'number' &&
    primaryProfile.estimatedFilamentGrams > 0
      ? `${Math.round(primaryProfile.estimatedFilamentGrams)} g`
      : null;

  const printHours =
    typeof primaryProfile?.estimatedPrintTimeMinutes === 'number' &&
    primaryProfile.estimatedPrintTimeMinutes > 0
      ? `${Math.round((primaryProfile.estimatedPrintTimeMinutes / 60) * 10) / 10} hours`
      : null;

  const layerNote = primaryProfile?.layerHeightMm
    ? `${primaryProfile.layerHeightMm} mm layer precision`
    : 'fine studio layer precision';

  const featureTags = cleanDescriptorList([...model.categories, ...model.tags], 4);
  const useCasePhrase =
    featureTags.length > 0
      ? `Ideal for ${featureTags.join(', ')} setups.`
      : `Designed for everyday ${categoryName.toLowerCase()} organization and display.`;

  const shortParts = [
    `Made-to-order ${baseMaterial} physical 3D print in ${categoryName}.`,
    filamentG ? `Approx. ${filamentG} studio build.` : 'Precision studio finish.',
  ];
  const shortDescription = shortParts.join(' ').slice(0, 220);

  const paragraphs: string[] = [
    `${model.title} is custom 3D printed on demand by Print Zilla Studio in durable ${baseMaterial} with ${layerNote} and hand-checked surface finishing before dispatch.`,
    useCasePhrase,
  ];

  const specDetails: string[] = [];
  if (filamentG) specDetails.push(`Estimated material mass: ${filamentG}`);
  if (printHours) specDetails.push(`Estimated studio print duration: ${printHours}`);
  if (primaryProfile?.plateCount && primaryProfile.plateCount > 1) {
    specDetails.push(`Multi-plate assembly: ${primaryProfile.plateCount} print plates`);
  }
  if (specDetails.length > 0) {
    paragraphs.push(`${specDetails.join(' • ')}.`);
  }

  if (attributionRequired) {
    paragraphs.push(
      `Manufactured as a physical print from "${model.title}" by ${model.creatorName} under ${model.licenseType}.`
    );
  }

  return {
    shortDescription,
    description: paragraphs.join(' '),
    descriptionSource: 'GENERATED_ORIGINAL',
  };
}
