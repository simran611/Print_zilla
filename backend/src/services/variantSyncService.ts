import type { PrismaClient, PricingRule } from '@prisma/client';
import { calculateProductPricing } from './pricingEngine.js';
import {
  type EvaluatedProfile,
  resolveMaterialsFromProfiles,
} from './profileSelector.js';

const STUDIO_COLOR_SWATCHES = [
  { name: 'Obsidian Black', hex: '#18181B' },
  { name: 'Pearl White', hex: '#F4F4F0' },
  { name: 'Metallic Gold', hex: '#C69A3B' },
];

function formatVariantLabel(title: string, idx: number): string {
  const cleaned = title
    .replace(/\b0\.\d+\s*mm\s*(?:layer|nozzle)?,?/gi, '')
    .replace(/\b\d+\s*walls?,?/gi, '')
    .replace(/\b\d+%\s*infill,?/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '')
    .trim();
  if (cleaned.length >= 3) {
    return cleaned.slice(0, 72);
  }
  return idx === 0 ? 'Standard Edition' : `Profile Option ${idx + 1}`;
}

/**
 * Creates/updates genuine customer-selectable ProductVariant rows backed by
 * real MakerWorld print profiles and studio finish colors. Functional-fit products
 * never receive arbitrary dimensional scale multipliers.
 */
export async function syncProductVariants(params: {
  prisma: PrismaClient;
  productId: string;
  makerworldModelId: string;
  categorySlug: string;
  baseMaterial: string;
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
    baseSellingPaise,
    rule,
    validCustomerProfiles,
    isFunctionalFit,
  } = params;

  // Clean unreferenced variants before syncing fresh profile-backed ones
  await prisma.productVariant.deleteMany({
    where: {
      productId,
      cartItems: { none: {} },
      orderItems: { none: {} },
    },
  });

  const createdSkus = new Set<string>();
  let variantCount = 0;

  if (validCustomerProfiles.length > 0) {
    // Up to 5 distinct eligible print profiles
    const primaryProfiles = validCustomerProfiles.slice(0, 5);
    const seenLabels = new Set<string>();

    for (let idx = 0; idx < primaryProfiles.length; idx++) {
      const evaluated = primaryProfiles[idx];
      const p = evaluated.profile;
      let label =
        idx === 0 && evaluated.classification === 'STANDARD_COMPLETE'
          ? 'Standard'
          : formatVariantLabel(p.title, idx);

      if (seenLabels.has(label.toLowerCase())) {
        label = `${label.slice(0, 56)} (#${idx + 1})`;
      }
      seenLabels.add(label.toLowerCase());

      // Functional-fit models disallow external scale profiles if flagged unexpectedly,
      // though distinct height/tray MakerWorld profiles (1:1 mechanical editions) are allowed.
      if (isFunctionalFit && evaluated.classification === 'SCALE_VARIANT') {
        continue;
      }

      const variantMat = resolveMaterialsFromProfiles(p, [evaluated], categorySlug);
      const variantPricing = calculateProductPricing({
        filamentGrams: p.estimatedFilamentGrams,
        printTimeMinutes: p.estimatedPrintTimeMinutes,
        rule,
        materialCostMultiplier: variantMat.materialCostMultiplier,
      });

      const colorsForProfile =
        idx === 0 ? STUDIO_COLOR_SWATCHES : [STUDIO_COLOR_SWATCHES[0]];

      for (const swatch of colorsForProfile) {
        const sku = `PZ-${makerworldModelId}-P${p.profileId}-${swatch.name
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
            material: variantMat.baseMaterial,
            scaleMultiplier: 1.0,
            priceDeltaPaise: variantPricing.finalSellingPaise - baseSellingPaise,
            sellingPricePaise: variantPricing.finalSellingPaise,
            sourceProfileId: p.profileId,
            estimatedFilamentG: p.estimatedFilamentGrams,
            estimatedPrintTimeMin: p.estimatedPrintTimeMinutes,
            inStock: true,
            stockCount: 25,
          },
          update: {
            sizeLabel: label,
            material: variantMat.baseMaterial,
            scaleMultiplier: 1.0,
            priceDeltaPaise: variantPricing.finalSellingPaise - baseSellingPaise,
            sellingPricePaise: variantPricing.finalSellingPaise,
            sourceProfileId: p.profileId,
            estimatedFilamentG: p.estimatedFilamentGrams,
            estimatedPrintTimeMin: p.estimatedPrintTimeMinutes,
          },
        });
        variantCount++;
      }
    }
  }

  if (variantCount === 0) {
    for (const swatch of STUDIO_COLOR_SWATCHES) {
      const sku = `PZ-${makerworldModelId}-STD-${swatch.name
        .replace(/\s+/g, '')
        .toUpperCase()}`.slice(0, 118);
      await prisma.productVariant.upsert({
        where: { sku },
        create: {
          productId,
          sku,
          sizeLabel: 'Standard',
          colorName: swatch.name,
          colorHex: swatch.hex,
          material: baseMaterial,
          scaleMultiplier: 1.0,
          priceDeltaPaise: 0,
          sellingPricePaise: baseSellingPaise,
          inStock: true,
          stockCount: 25,
        },
        update: {
          material: baseMaterial,
          priceDeltaPaise: 0,
          sellingPricePaise: baseSellingPaise,
        },
      });
      variantCount++;
    }
  }

  return variantCount;
}
