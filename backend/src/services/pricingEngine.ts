import type { PricingRule } from '@prisma/client';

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

  const usedFallbackSpecs = !(hasFilament && hasPrintTime);
  const effectiveFilamentGrams = hasFilament
    ? input.filamentGrams!
    : Number(rule.fallbackFilamentG);
  const effectivePrintTimeMinutes = hasPrintTime
    ? input.printTimeMinutes!
    : rule.fallbackPrintTimeMin;

  const printHours = effectivePrintTimeMinutes / 60;
  const wasteFactor = 1 + Number(rule.wasteFactorPercent) / 100;

  // 1. Material cost (with waste factor & detected filament multiplier)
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

  // 2. Machine depreciation + electricity cost
  const electricityCostPaise = Math.round(
    (rule.printerWattageWatts / 1000) * printHours * rule.electricityKwhRatePaise
  );
  const machineWearPaise = Math.round(printHours * rule.machineHourlyRatePaise);
  const machineElectricityPaise = electricityCostPaise + machineWearPaise;

  // 3. Labour + handling
  const laborCostPaise = Math.round(
    rule.laborBasePaise + printHours * rule.laborPerHourPaise
  );

  // 4. Packaging
  const packagingCostPaise = rule.packagingCostPaise;

  // 5. Total unit cost
  const calculatedCostPaise =
    materialCostPaise + machineElectricityPaise + laborCostPaise + packagingCostPaise;

  // 6. Margin formula: selling = cost / (1 - margin)
  const marginFraction = Math.min(0.85, Math.max(0.05, Number(rule.targetMarginPercent) / 100));
  const rawSelling = calculatedCostPaise / (1 - marginFraction);
  const steppedSelling = roundToStep(rawSelling, rule.roundingStepPaise);
  const calculatedSellingPaise = Math.max(rule.minSellingPricePaise, steppedSelling);

  // Respect manual admin override if explicitly set
  const finalSellingPaise =
    typeof input.priceOverridePaise === 'number' && input.priceOverridePaise > 0
      ? input.priceOverridePaise
      : calculatedSellingPaise;

  // 7. MRP & discount percentage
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
