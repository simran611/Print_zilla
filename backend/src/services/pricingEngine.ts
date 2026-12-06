import type { PricingRule } from '@prisma/client';

/**
 * Standard Print Zilla per-gram pricing rate: ₹5 per gram (500 paise/gram).
 */
export const PRICE_PER_GRAM_PAISE = 500;

export interface PricingCalculationInput {
  filamentGrams: number | null | undefined;
  printTimeMinutes: number | null | undefined;
  rule: PricingRule;
  priceOverridePaise?: number | null;
  materialCostMultiplier?: number;
}

export interface PricingCalculationResult {
  materialCostPaise: number;
  machineElectricityPaise: number;
  laborCostPaise: number;
  packagingCostPaise: number;
  calculatedCostPaise: number;
  calculatedSellingPaise: number;
  finalSellingPaise: number;
  mrpPaise: number;
  discountPercent: number;
  usedFallbackSpecs: boolean;
  needsSpecReview: boolean;
  specsSource: 'PROFILE' | 'CATEGORY_FALLBACK';
  effectiveFilamentGrams: number;
  effectivePrintTimeMinutes: number;
}

/**
 * Computes weight-based selling price at ₹5 per gram (rounded to whole ₹1).
 * For example: 10g -> ₹50 (5000 paise), 50g -> ₹250, 73g -> ₹365.
 */
export function calculateWeightBasedPricePaise(
  grams: number,
  ratePaisePerGram = PRICE_PER_GRAM_PAISE
): number {
  const safeGrams = Number.isFinite(grams) && grams > 0 ? grams : 1;
  return Math.max(ratePaisePerGram, Math.round(safeGrams) * ratePaisePerGram);
}

function roundToStep(valuePaise: number, stepPaise: number): number {
  if (stepPaise <= 1) return Math.round(valuePaise);
  return Math.round(valuePaise / stepPaise) * stepPaise;
}

export function calculateProductPricing(
  input: PricingCalculationInput
): PricingCalculationResult {
  const { rule } = input;

  const hasFilament =
    typeof input.filamentGrams === 'number' &&
    Number.isFinite(input.filamentGrams) &&
    input.filamentGrams > 0;
  const hasPrintTime =
    typeof input.printTimeMinutes === 'number' &&
    Number.isFinite(input.printTimeMinutes) &&
    input.printTimeMinutes > 0;

  const usedFallbackSpecs = !hasFilament;
  const effectiveFilamentGrams = hasFilament
    ? input.filamentGrams!
    : Number(rule.fallbackFilamentG);
  const effectivePrintTimeMinutes = hasPrintTime
    ? input.printTimeMinutes!
    : rule.fallbackPrintTimeMin;

  const printHours = effectivePrintTimeMinutes / 60;
  const wasteFactor = 1 + Number(rule.wasteFactorPercent) / 100;

  const matMultiplier =
    typeof input.materialCostMultiplier === 'number' && input.materialCostMultiplier > 0
      ? input.materialCostMultiplier
      : 1.0;
  const materialCostPaise = Math.round(
    (effectiveFilamentGrams / 1000) *
      rule.filamentCostPerKgPaise *
      matMultiplier *
      wasteFactor
  );

  const electricityCostPaise = Math.round(
    (rule.printerWattageWatts / 1000) * printHours * rule.electricityKwhRatePaise
  );
  const machineWearPaise = Math.round(printHours * rule.machineHourlyRatePaise);
  const machineElectricityPaise = electricityCostPaise + machineWearPaise;

  const laborCostPaise = Math.round(
    rule.laborBasePaise + printHours * rule.laborPerHourPaise
  );

  const packagingCostPaise = rule.packagingCostPaise;

  const calculatedCostPaise =
    materialCostPaise + machineElectricityPaise + laborCostPaise + packagingCostPaise;

  // Weight-based pricing: ₹5 per gram (e.g. 10g -> ₹50, 73g -> ₹365)
  const calculatedSellingPaise = calculateWeightBasedPricePaise(effectiveFilamentGrams);

  const finalSellingPaise =
    typeof input.priceOverridePaise === 'number' && input.priceOverridePaise > 0
      ? input.priceOverridePaise
      : calculatedSellingPaise;

  const mrpMarkup = 1 + Number(rule.mrpMarkupPercent) / 100;
  const rawMrp = roundToStep(finalSellingPaise * mrpMarkup, rule.roundingStepPaise);
  const mrpPaise = Math.max(finalSellingPaise, rawMrp);
  const discountPercent =
    mrpPaise > finalSellingPaise
      ? Math.round(((mrpPaise - finalSellingPaise) / mrpPaise) * 100)
      : 0;

  return {
    materialCostPaise,
    machineElectricityPaise,
    laborCostPaise,
    packagingCostPaise,
    calculatedCostPaise,
    calculatedSellingPaise,
    finalSellingPaise,
    mrpPaise,
    discountPercent,
    usedFallbackSpecs,
    needsSpecReview: usedFallbackSpecs,
    specsSource: usedFallbackSpecs ? 'CATEGORY_FALLBACK' : 'PROFILE',
    effectiveFilamentGrams,
    effectivePrintTimeMinutes,
  };
}
