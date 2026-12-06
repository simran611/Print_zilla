import type { PrismaClient, PricingRule } from '@prisma/client';
import { calculateWeightBasedPricePaise } from './pricingEngine.js';
import {
  type EvaluatedProfile,
  resolveMaterialsFromProfiles,
} from './profileSelector.js';

const STUDIO_COLOR_SWATCHES = [
  { name: 'Obsidian Black', hex: '#18181B' },
  { name: 'Pearl White', hex: '#F4F4F0' },
  { name: 'Metallic Gold', hex: '#C69A3B' },
];

/**
 * Generates clean 4–5 selectable weight options (e.g., 50g, 60g, 73g, 90g, 110g)
 * centered around the MakerWorld model weight, priced strictly at ₹5 per gram.
 */
export function buildWeightOptionTiers(baseWeightGrams: number): number[] {
  const base = Math.max(5, Math.round(baseWeightGrams));
  const candidates = new Set<number>([base]);

  if (base <= 45) {
    for (const preset of [base, base + 10, base + 20, 50, 60]) {
      if (preset >= 5) candidates.add(preset);
    }
  } else {
    const stepLow1 = Math.max(10, Math.round((base * 0.7) / 10) * 10);
    const stepLow2 = Math.max(10, Math.round((base * 0.85) / 10) * 10);
    const stepHigh1 = Math.max(base + 10, Math.round((base * 1.25) / 10) * 10);
    const stepHigh2 = Math.max(stepHigh1 + 10, Math.round((base * 1.5) / 10) * 10);
    for (const w of [stepLow1, stepLow2, base, stepHigh1, stepHigh2]) {
      candidates.add(w);
    }
    if (base >= 45 && base <= 85) {
      candidates.add(50);
      candidates.add(60);
    }
  }

  return [...candidates].sort((a, b) => a - b).slice(0, 5);
}

/**
 * Creates/updates customer-selectable ProductVariant rows backed by real MakerWorld weights
 * and scaled weight tiers (e.g., 50g, 60g, 73g), priced at ₹5/gram.
 */
export async function syncProductVariants(params: {
  prisma: PrismaClient;
  productId: string;
  makerworldModelId: string;
  categorySlug: string;
  baseMaterial: string;
  baseWeightGrams?: number;
  baseSellingPaise: number;
  rule: PricingRule;
  validCustomerProfiles: EvaluatedProfile[];
  isFunctionalFit: boolean;
}): Promise<number> {
  const {
    prisma,
    productId,
    makerworldModelId,
    categorySlug,
    baseMaterial,
    baseWeightGrams,
    baseSellingPaise,
    rule,
    validCustomerProfiles,
    isFunctionalFit,
  } = params;

  await prisma.productVariant.deleteMany({
    where: {
      productId,
      cartItems: { none: {} },
      orderItems: { none: {} },
    },
  });

  const resolvedBaseGrams =
    typeof baseWeightGrams === 'number' && Number.isFinite(baseWeightGrams) && baseWeightGrams > 0
      ? Math.max(5, Math.round(baseWeightGrams))
      : Math.max(5, Math.round(Number(rule.fallbackFilamentG) || 50));

  const tierMap = new Map<
    number,
    {
      grams: number;
      material: string;
      profileId?: string;
      printTimeMin?: number;
    }
  >();

  // First record genuine MakerWorld profile weights
  for (const evaluated of validCustomerProfiles.slice(0, 5)) {
    const p = evaluated.profile;
    if (isFunctionalFit && evaluated.classification === 'SCALE_VARIANT') {
      continue;
    }
    const g = p.estimatedFilamentGrams ? Math.max(5, Math.round(p.estimatedFilamentGrams)) : null;
    if (!g || tierMap.has(g)) continue;
    const mat = resolveMaterialsFromProfiles(p, [evaluated], categorySlug);
    tierMap.set(g, {
      grams: g,
      material: mat.baseMaterial,
      profileId: p.profileId,
      printTimeMin: p.estimatedPrintTimeMinutes,
    });
  }

  // Ensure crisp selectable weight options around the base weight (e.g. 50g, 60g, 73g, ...)
  for (const tierGrams of buildWeightOptionTiers(resolvedBaseGrams)) {
    if (!tierMap.has(tierGrams)) {
      tierMap.set(tierGrams, {
        grams: tierGrams,
        material: baseMaterial,
        profileId: validCustomerProfiles[0]?.profile.profileId,
        printTimeMin: validCustomerProfiles[0]?.profile.estimatedPrintTimeMinutes
          ? Math.round(
              (validCustomerProfiles[0].profile.estimatedPrintTimeMinutes * tierGrams) /
                resolvedBaseGrams
            )
          : undefined,
      });
    }
  }

  const orderedTiers = [...tierMap.values()]
    .sort((a, b) => a.grams - b.grams)
    .slice(0, 6);

  const createdSkus = new Set<string>();
  let variantCount = 0;

  for (const tier of orderedTiers) {
    const label = `${tier.grams}g`;
    const variantSellingPaise = calculateWeightBasedPricePaise(tier.grams);
    const scaleMultiplier = Math.round((tier.grams / resolvedBaseGrams) * 1000) / 1000;

    for (const swatch of STUDIO_COLOR_SWATCHES) {
      const sku = `PZ-${makerworldModelId}-W${tier.grams}G-${swatch.name
        .replace(/\s+/g, '')
        .toUpperCase()}`.slice(0, 118);

      if (createdSkus.has(sku)) continue;
      createdSkus.add(sku);

      await prisma.productVariant.upsert({
        where: { sku },
        create: {
          productId,
          sku,
          sizeLabel: label,
          colorName: swatch.name,
          colorHex: swatch.hex,
          material: tier.material,
          scaleMultiplier,
          priceDeltaPaise: variantSellingPaise - baseSellingPaise,
          sellingPricePaise: variantSellingPaise,
          sourceProfileId: tier.profileId ?? null,
          estimatedFilamentG: tier.grams,
          estimatedPrintTimeMin: tier.printTimeMin ?? null,
          inStock: true,
          stockCount: 25,
        },
        update: {
          sizeLabel: label,
          material: tier.material,
          scaleMultiplier,
          priceDeltaPaise: variantSellingPaise - baseSellingPaise,
          sellingPricePaise: variantSellingPaise,
          sourceProfileId: tier.profileId ?? null,
          estimatedFilamentG: tier.grams,
          estimatedPrintTimeMin: tier.printTimeMin ?? null,
        },
      });
      variantCount++;
    }
  }

  return variantCount;
}
