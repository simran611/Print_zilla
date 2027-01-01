import type { Prisma, PrismaClient } from '@prisma/client';

export const LAMP_FLAT_PRICE_PAISE = 159_900; // ₹1,599
export const LAMP_MRP_PAISE = 199_900; // ₹1,999
export const HELMET_FLAT_PRICE_PAISE = 120_000; // ₹1,200
export const HELMET_MRP_PAISE = 150_000; // ₹1,500
export const HELMET_SIZE_LABEL = 'Full Human Head Size';

export interface SizeVariantTierSpec {
  sizeLabel: '8 cm' | '10 cm' | '15 cm';
  skuSuffix: '8CM' | '10CM' | '15CM';
  pricePaise: number;
  mrpPaise: number;
  estimatedGrams: number;
  estimatedHeightMm: number;
  scaleMultiplier: number;
}

export const SIZE_VARIANT_TIERS: readonly SizeVariantTierSpec[] = [
  {
    sizeLabel: '8 cm',
    skuSuffix: '8CM',
    pricePaise: 89_900, // ₹899
    mrpPaise: 112_900,
    estimatedGrams: 180,
    estimatedHeightMm: 80,
    scaleMultiplier: 1,
  },
  {
    sizeLabel: '10 cm',
    skuSuffix: '10CM',
    pricePaise: 109_900, // ₹1,099
    mrpPaise: 137_900,
    estimatedGrams: 220,
    estimatedHeightMm: 100,
    scaleMultiplier: 1.25,
  },
  {
    sizeLabel: '15 cm',
    skuSuffix: '15CM',
    pricePaise: 160_000, // ₹1,600
    mrpPaise: 199_900,
    estimatedGrams: 320,
    estimatedHeightMm: 150,
    scaleMultiplier: 1.875,
  },
] as const;

export const DEFAULT_SIZE_TIER = SIZE_VARIANT_TIERS[0];

export type PricingPolicyKind = 'lamp' | 'helmet' | 'keychain' | 'size_tiers';

const LAMP_TITLE_REGEX = /\b(lamp|lamps|lantern|lanterns|l[aá]mpara|l[aá]mparas|lightbox|light\s*box)\b/i;
const HELMET_PRIMARY_REGEX =
  /\b(helmet|helmets|wearable\s+(?:mask|helmet)|cosplay\s+(?:mask|helmet)|(?:full[\s-]*head|life[\s-]*size)\s+(?:mask|helmet)|gladiator\s+mask|combat\s+mask|dr\.?\s*doom\s+mask|sakura\s+mask)\b/i;
const HELMET_CONTEXT_MASK_REGEX =
  /\bmask\b(?=.*\b(wearable|cosplay|oni|doom|cyberpunk|tactical|samurai|iron\s*man|spider[\s-]*man|batman)\b)|\b(wearable|cosplay|oni|doom|cyberpunk|tactical|samurai|iron\s*man|spider[\s-]*man|batman)\b(?=.*\bmask\b)/i;
const HELMET_NON_WEARABLE_REGEX =
  /\b(stand|holder|controller\s*holder|controllerholder|wall[\s-]*mount|hook|mount|keychain|keyring|display\s*base|plaque)\b/i;

export function isHelmetProduct(productName?: string | null): boolean {
  const name = productName ?? '';
  if (!name || HELMET_NON_WEARABLE_REGEX.test(name)) {
    return false;
  }
  return HELMET_PRIMARY_REGEX.test(name) || HELMET_CONTEXT_MASK_REGEX.test(name);
}

export function isLampProduct(
  categorySlug?: string | null,
  productName?: string | null
): boolean {
  if ((categorySlug ?? '').toLowerCase() === 'lamps-lighting') {
    return true;
  }
  return LAMP_TITLE_REGEX.test(productName ?? '');
}

export function resolvePricingPolicyKind(
  categorySlug?: string | null,
  productName?: string | null
): PricingPolicyKind {
  if (isLampProduct(categorySlug, productName)) {
    return 'lamp';
  }
  if ((categorySlug ?? '').toLowerCase() === 'keychains') {
    return 'keychain';
  }
  if (isHelmetProduct(productName)) {
    return 'helmet';
  }
  return 'size_tiers';
}

export function matchSizeVariantTier(
  sizeLabel?: string | null,
  variantSku?: string | null
): SizeVariantTierSpec | null {
  const normalizedSize = (sizeLabel ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (normalizedSize) {
    for (const tier of SIZE_VARIANT_TIERS) {
      if (tier.sizeLabel.replace(/\s+/g, '').toLowerCase() === normalizedSize) {
        return tier;
      }
    }
  }
  const normalizedSku = (variantSku ?? '').trim().toUpperCase();
  if (normalizedSku) {
    for (const tier of SIZE_VARIANT_TIERS) {
      if (normalizedSku.endsWith(`-${tier.skuSuffix}`)) {
        return tier;
      }
    }
  }
  return null;
}

export function buildSizeVariantSku(slugOrId: string, skuSuffix: SizeVariantTierSpec['skuSuffix']): string {
  const token = slugOrId
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 96);
  return `PZ-${token}-${skuSuffix}`;
}

export function computeDiscountPercent(mrpPaise: number, sellingPaise: number): number {
  if (mrpPaise <= sellingPaise || mrpPaise <= 0) return 0;
  return Math.round(((mrpPaise - sellingPaise) / mrpPaise) * 100);
}

export function hasAdminManualPriceOverride(product: {
  isAutoPriced?: boolean;
  priceOverridePaise?: number | null;
}): boolean {
  return product.isAutoPriced === false || (product.priceOverridePaise !== null && product.priceOverridePaise !== undefined);
}

export interface PolicyVariantInput {
  id?: string;
  sku: string;
  sizeLabel: string;
  colorName: string;
  colorHex: string;
  material: string;
  sellingPricePaise: number | null;
  priceDeltaPaise: number;
  estimatedFilamentG: unknown;
  estimatedPrintTimeMin: number | null;
  inStock: boolean;
  stockCount?: number;
}

export interface ResolvedCatalogPolicyPricing {
  kind: PricingPolicyKind;
  isManualOverride: boolean;
  sellingPricePaise: number;
  mrpPaise: number;
  discountPercent: number;
  sizes: string[];
  variantOptions: Array<{
    sku: string;
    sizeLabel: string;
    colorName: string;
    colorHex: string;
    material: string;
    price: number;
    priceDelta: number;
    estimatedFilamentG: number | null;
    estimatedPrintTimeMin: number | null;
    inStock: boolean;
  }>;
}

export function resolveCatalogPolicyPricing(params: {
  productId: string;
  slug: string;
  name: string;
  categorySlug: string;
  baseMaterial: string;
  sellingPricePaise: number;
  mrpPaise: number;
  discountPercent: number;
  isAutoPriced?: boolean;
  priceOverridePaise?: number | null;
  isAvailable?: boolean;
  variants: PolicyVariantInput[];
}): ResolvedCatalogPolicyPricing {
  const kind = resolvePricingPolicyKind(params.categorySlug, params.name);
  const isManualOverride = hasAdminManualPriceOverride(params);
  const available = params.isAvailable !== false;

  if (isManualOverride || kind === 'keychain') {
    const sorted = [...params.variants].sort((a, b) => {
      const ta = matchSizeVariantTier(a.sizeLabel, a.sku);
      const tb = matchSizeVariantTier(b.sizeLabel, b.sku);
      if (ta && tb) return ta.estimatedHeightMm - tb.estimatedHeightMm;
      const wa = a.estimatedFilamentG ? Number(a.estimatedFilamentG) : 0;
      const wb = b.estimatedFilamentG ? Number(b.estimatedFilamentG) : 0;
      return wa - wb;
    });
    const uniqueSizes = [...new Set(sorted.map((v) => v.sizeLabel))];
    const fallbackWeightG = Math.max(5, Math.round(params.sellingPricePaise / 500));
    return {
      kind,
      isManualOverride,
      sellingPricePaise: params.sellingPricePaise,
      mrpPaise: params.mrpPaise,
      discountPercent: params.discountPercent,
      sizes: uniqueSizes.length > 0 ? uniqueSizes : kind === 'lamp' ? ['Standard'] : [`${fallbackWeightG}g`],
      variantOptions: sorted.map((v) => ({
        sku: v.sku,
        sizeLabel: v.sizeLabel,
        colorName: v.colorName,
        colorHex: v.colorHex,
        material: v.material,
        price: Math.round((v.sellingPricePaise ?? params.sellingPricePaise + v.priceDeltaPaise) / 100),
        priceDelta: Math.round(v.priceDeltaPaise / 100),
        estimatedFilamentG: v.estimatedFilamentG ? Number(v.estimatedFilamentG) : null,
        estimatedPrintTimeMin: v.estimatedPrintTimeMin ?? null,
        inStock: available && v.inStock,
      })),
    };
  }

  if (kind === 'lamp') {
    return {
      kind,
      isManualOverride: false,
      sellingPricePaise: LAMP_FLAT_PRICE_PAISE,
      mrpPaise: LAMP_MRP_PAISE,
      discountPercent: computeDiscountPercent(LAMP_MRP_PAISE, LAMP_FLAT_PRICE_PAISE),
      sizes: ['Standard'],
      variantOptions: [],
    };
  }

  if (kind === 'helmet') {
    return {
      kind,
      isManualOverride: false,
      sellingPricePaise: HELMET_FLAT_PRICE_PAISE,
      mrpPaise: HELMET_MRP_PAISE,
      discountPercent: computeDiscountPercent(HELMET_MRP_PAISE, HELMET_FLAT_PRICE_PAISE),
      sizes: [HELMET_SIZE_LABEL],
      variantOptions: [],
    };
  }

  // Standard 3-size cm variant pricing: 8 cm (₹899), 10 cm (₹1,099), 15 cm (₹1,600)
  const existingBySize = new Map<string, PolicyVariantInput>();
  for (const v of params.variants) {
    const matched = matchSizeVariantTier(v.sizeLabel, v.sku);
    if (matched && !existingBySize.has(matched.sizeLabel)) {
      existingBySize.set(matched.sizeLabel, v);
    }
  }

  const baseSellingPaise = DEFAULT_SIZE_TIER.pricePaise;
  const baseMrpPaise = DEFAULT_SIZE_TIER.mrpPaise;
  const anyExistingInStock =
    params.variants.length === 0 ? true : params.variants.some((v) => v.inStock);

  const variantOptions = SIZE_VARIANT_TIERS.map((tier) => {
    const existing = existingBySize.get(tier.sizeLabel);
    const tierInStock = available && (existing ? existing.inStock : anyExistingInStock);
    return {
      sku: existing?.sku ?? buildSizeVariantSku(params.productId || params.slug, tier.skuSuffix),
      sizeLabel: tier.sizeLabel,
      colorName: existing?.colorName ?? 'Obsidian Black',
      colorHex: existing?.colorHex ?? '#18181B',
      material: existing?.material ?? params.baseMaterial,
      price: Math.round(tier.pricePaise / 100),
      priceDelta: Math.round((tier.pricePaise - baseSellingPaise) / 100),
      estimatedFilamentG: existing?.estimatedFilamentG
        ? Number(existing.estimatedFilamentG)
        : tier.estimatedGrams,
      estimatedPrintTimeMin: existing?.estimatedPrintTimeMin ?? null,
      inStock: tierInStock,
    };
  });

  return {
    kind,
    isManualOverride: false,
    sellingPricePaise: baseSellingPaise,
    mrpPaise: baseMrpPaise,
    discountPercent: computeDiscountPercent(baseMrpPaise, baseSellingPaise),
    sizes: SIZE_VARIANT_TIERS.map((t) => t.sizeLabel),
    variantOptions,
  };
}

export function resolveAuthoritativeLinePricing(params: {
  product: {
    name?: string | null;
    sellingPricePaise: number;
    mrpPaise: number;
    isAutoPriced?: boolean;
    priceOverridePaise?: number | null;
    category?: { slug?: string | null } | null;
  };
  variant?: {
    id?: string;
    sku?: string | null;
    sizeLabel?: string | null;
    sellingPricePaise?: number | null;
    priceDeltaPaise?: number;
  } | null;
  requestedSizeLabel?: string | null;
  requestedVariantSku?: string | null;
}): {
  unitSellingPaise: number;
  unitMrpPaise: number;
  resolvedSizeLabel: string;
} {
  const { product, variant, requestedSizeLabel, requestedVariantSku } = params;
  const kind = resolvePricingPolicyKind(product.category?.slug ?? null, product.name ?? null);
  const manualOverride = hasAdminManualPriceOverride(product);

  if (manualOverride || kind === 'keychain' || !product.category?.slug) {
    const unitSellingPaise =
      variant?.sellingPricePaise ??
      (variant ? product.sellingPricePaise + (variant.priceDeltaPaise ?? 0) : product.sellingPricePaise);
    return {
      unitSellingPaise,
      unitMrpPaise: Math.max(unitSellingPaise, product.mrpPaise),
      resolvedSizeLabel: variant?.sizeLabel ?? requestedSizeLabel ?? 'Standard',
    };
  }

  if (kind === 'lamp') {
    return {
      unitSellingPaise: LAMP_FLAT_PRICE_PAISE,
      unitMrpPaise: Math.max(LAMP_FLAT_PRICE_PAISE, LAMP_MRP_PAISE),
      resolvedSizeLabel: 'Standard',
    };
  }

  if (kind === 'helmet') {
    return {
      unitSellingPaise: HELMET_FLAT_PRICE_PAISE,
      unitMrpPaise: Math.max(HELMET_FLAT_PRICE_PAISE, HELMET_MRP_PAISE),
      resolvedSizeLabel: HELMET_SIZE_LABEL,
    };
  }

  const matchedTier =
    matchSizeVariantTier(requestedSizeLabel, requestedVariantSku) ??
    matchSizeVariantTier(variant?.sizeLabel, variant?.sku) ??
    DEFAULT_SIZE_TIER;

  return {
    unitSellingPaise: matchedTier.pricePaise,
    unitMrpPaise: Math.max(matchedTier.pricePaise, matchedTier.mrpPaise),
    resolvedSizeLabel: matchedTier.sizeLabel,
  };
}

/**
 * Ensures cm-based ProductVariant rows exist in PostgreSQL when a customer selects
 * a size variant on an auto-priced non-lamp product that hasn't been backfilled yet.
 */
export async function ensureProductSizeVariantsPersisted(params: {
  prisma: PrismaClient;
  product: {
    id: string;
    slug: string;
    name: string;
    baseMaterial: string;
    isAutoPriced?: boolean;
    priceOverridePaise?: number | null;
    isAvailable?: boolean;
    category?: { slug?: string | null } | null;
    variants: Array<{
      id: string;
      sku: string;
      sizeLabel: string;
      colorName: string;
      colorHex: string;
      material: string;
      sellingPricePaise: number | null;
      priceDeltaPaise: number;
      inStock: boolean;
      stockCount: number;
    }>;
  };
}) {
  const { prisma, product } = params;
  const categorySlug = product.category?.slug ?? null;
  if (!categorySlug || hasAdminManualPriceOverride(product)) {
    return product.variants;
  }

  const kind = resolvePricingPolicyKind(categorySlug, product.name);
  if (kind !== 'size_tiers') {
    return product.variants;
  }

  const existingLabels = new Set(product.variants.map((v) => v.sizeLabel));
  const missingTiers = SIZE_VARIANT_TIERS.filter((t) => !existingLabels.has(t.sizeLabel));
  if (missingTiers.length === 0 || typeof prisma.productVariant?.createMany !== 'function') {
    return product.variants;
  }

  const isInStock = product.isAvailable !== false;
  const rows: Prisma.ProductVariantCreateManyInput[] = missingTiers.map((tier) => ({
    productId: product.id,
    sku: buildSizeVariantSku(product.id || product.slug, tier.skuSuffix),
    sizeLabel: tier.sizeLabel,
    colorName: 'Obsidian Black',
    colorHex: '#18181B',
    material: product.baseMaterial || 'PLA+',
    scaleMultiplier: tier.scaleMultiplier,
    priceDeltaPaise: tier.pricePaise - DEFAULT_SIZE_TIER.pricePaise,
    sellingPricePaise: tier.pricePaise,
    estimatedFilamentG: tier.estimatedGrams,
    inStock: isInStock,
    stockCount: isInStock ? 25 : 0,
  }));

  await prisma.productVariant.createMany({
    data: rows,
    skipDuplicates: true,
  });

  if (typeof prisma.productVariant?.findMany === 'function') {
    return prisma.productVariant.findMany({
      where: { productId: product.id, deletedAt: null },
    });
  }

  return product.variants;
}

let catalogPolicyBackfillPromise: Promise<void> | null = null;

/**
 * One-time idempotent DB backfill per server process so sorted shop queries
 * (price-asc / price-desc) and Admin product views reflect the updated cm & lamp pricing.
 */
export function triggerCatalogSizePricingBackfill(
  prisma: PrismaClient,
  onCompleted?: () => void
): void {
  if (catalogPolicyBackfillPromise) return;
  if (
    typeof prisma.product?.findMany !== 'function' ||
    typeof prisma.product?.updateMany !== 'function' ||
    typeof prisma.productVariant?.createMany !== 'function'
  ) {
    return;
  }

  catalogPolicyBackfillPromise = (async () => {
    try {
      if (typeof prisma.product?.count === 'function') {
        const pendingCount = await prisma.product.count({
          where: {
            deletedAt: null,
            isAutoPriced: true,
            priceOverridePaise: null,
            category: { slug: { not: 'keychains' } },
            OR: [
              {
                sellingPricePaise: {
                  notIn: [
                    DEFAULT_SIZE_TIER.pricePaise,
                    LAMP_FLAT_PRICE_PAISE,
                    HELMET_FLAT_PRICE_PAISE,
                  ],
                },
              },
              {
                name: { contains: 'helmet', mode: 'insensitive' },
                sellingPricePaise: { not: HELMET_FLAT_PRICE_PAISE },
              },
              {
                name: { contains: 'mask', mode: 'insensitive' },
                sellingPricePaise: { not: HELMET_FLAT_PRICE_PAISE },
              },
            ],
          },
        });
        if (pendingCount === 0) {
          return;
        }
      }

      const products = await prisma.product.findMany({
        where: {
          deletedAt: null,
          isAutoPriced: true,
          priceOverridePaise: null,
        },
        select: {
          id: true,
          slug: true,
          name: true,
          baseMaterial: true,
          sellingPricePaise: true,
          mrpPaise: true,
          isAvailable: true,
          category: { select: { slug: true } },
          variants: {
            where: { deletedAt: null },
            select: {
              id: true,
              sizeLabel: true,
              sellingPricePaise: true,
            },
          },
        },
      });

      const lampIdsToUpdate: string[] = [];
      const helmetIdsToUpdate: string[] = [];
      const sizeTierIdsToUpdate: string[] = [];
      const flatVariantProductIds: string[] = [];
      const variantsToCreate: Prisma.ProductVariantCreateManyInput[] = [];
      const legacyVariantProductIds: string[] = [];

      for (const p of products) {
        const kind = resolvePricingPolicyKind(p.category.slug, p.name);
        if (kind === 'lamp') {
          if (p.sellingPricePaise !== LAMP_FLAT_PRICE_PAISE || p.mrpPaise !== LAMP_MRP_PAISE) {
            lampIdsToUpdate.push(p.id);
          }
          if (p.variants.length > 0) {
            flatVariantProductIds.push(p.id);
          }
        } else if (kind === 'helmet') {
          if (p.sellingPricePaise !== HELMET_FLAT_PRICE_PAISE || p.mrpPaise !== HELMET_MRP_PAISE) {
            helmetIdsToUpdate.push(p.id);
          }
          if (p.variants.length > 0) {
            flatVariantProductIds.push(p.id);
          }
        } else if (kind === 'size_tiers') {
          if (
            p.sellingPricePaise !== DEFAULT_SIZE_TIER.pricePaise ||
            p.mrpPaise !== DEFAULT_SIZE_TIER.mrpPaise
          ) {
            sizeTierIdsToUpdate.push(p.id);
          }
          const existingSizes = new Set(p.variants.map((v) => v.sizeLabel));
          const hasLegacy = p.variants.some((v) => !matchSizeVariantTier(v.sizeLabel));
          if (hasLegacy) {
            legacyVariantProductIds.push(p.id);
          }
          for (const tier of SIZE_VARIANT_TIERS) {
            if (!existingSizes.has(tier.sizeLabel)) {
              variantsToCreate.push({
                productId: p.id,
                sku: buildSizeVariantSku(p.id || p.slug, tier.skuSuffix),
                sizeLabel: tier.sizeLabel,
                colorName: 'Obsidian Black',
                colorHex: '#18181B',
                material: p.baseMaterial || 'PLA+',
                scaleMultiplier: tier.scaleMultiplier,
                priceDeltaPaise: tier.pricePaise - DEFAULT_SIZE_TIER.pricePaise,
                sellingPricePaise: tier.pricePaise,
                estimatedFilamentG: tier.estimatedGrams,
                inStock: p.isAvailable !== false,
                stockCount: p.isAvailable !== false ? 25 : 0,
              });
            }
          }
        }
      }

      if (lampIdsToUpdate.length > 0) {
        await prisma.product.updateMany({
          where: { id: { in: lampIdsToUpdate } },
          data: {
            sellingPricePaise: LAMP_FLAT_PRICE_PAISE,
            mrpPaise: LAMP_MRP_PAISE,
            discountPercent: computeDiscountPercent(LAMP_MRP_PAISE, LAMP_FLAT_PRICE_PAISE),
          },
        });
      }

      if (helmetIdsToUpdate.length > 0) {
        await prisma.product.updateMany({
          where: { id: { in: helmetIdsToUpdate } },
          data: {
            sellingPricePaise: HELMET_FLAT_PRICE_PAISE,
            mrpPaise: HELMET_MRP_PAISE,
            discountPercent: computeDiscountPercent(HELMET_MRP_PAISE, HELMET_FLAT_PRICE_PAISE),
          },
        });
      }

      if (flatVariantProductIds.length > 0 && typeof prisma.productVariant?.deleteMany === 'function') {
        await prisma.productVariant.deleteMany({
          where: {
            productId: { in: flatVariantProductIds },
            cartItems: { none: {} },
            orderItems: { none: {} },
          },
        });
      }

      if (sizeTierIdsToUpdate.length > 0) {
        await prisma.product.updateMany({
          where: { id: { in: sizeTierIdsToUpdate } },
          data: {
            sellingPricePaise: DEFAULT_SIZE_TIER.pricePaise,
            mrpPaise: DEFAULT_SIZE_TIER.mrpPaise,
            discountPercent: computeDiscountPercent(
              DEFAULT_SIZE_TIER.mrpPaise,
              DEFAULT_SIZE_TIER.pricePaise
            ),
          },
        });
      }

      if (legacyVariantProductIds.length > 0 && typeof prisma.productVariant?.deleteMany === 'function') {
        await prisma.productVariant.deleteMany({
          where: {
            productId: { in: legacyVariantProductIds },
            sizeLabel: { notIn: SIZE_VARIANT_TIERS.map((t) => t.sizeLabel) },
            cartItems: { none: {} },
            orderItems: { none: {} },
          },
        });
      }

      if (variantsToCreate.length > 0) {
        await prisma.productVariant.createMany({
          data: variantsToCreate,
          skipDuplicates: true,
        });
      }

      if (
        lampIdsToUpdate.length > 0 ||
        helmetIdsToUpdate.length > 0 ||
        sizeTierIdsToUpdate.length > 0 ||
        variantsToCreate.length > 0
      ) {
        onCompleted?.();
      }
    } catch {
      // Allow retry if transient error occurred
      catalogPolicyBackfillPromise = null;
    }
  })();
}
