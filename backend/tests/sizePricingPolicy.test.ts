import { describe, expect, it } from 'vitest';
import {
  HELMET_FLAT_PRICE_PAISE,
  HELMET_SIZE_LABEL,
  LAMP_FLAT_PRICE_PAISE,
  resolveAuthoritativeLinePricing,
  resolveCatalogPolicyPricing,
} from '../src/services/sizePricingPolicy.js';
import {
  extractSimilarityProfile,
  rankSimilarCandidates,
} from '../src/services/similarProducts.js';

describe('Size Variant & Lamp Pricing Policy', () => {
  it('assigns 8 cm (₹899), 10 cm (₹1099), 15 cm (₹1600) variants to action figures and other non-lamp products', () => {
    const res = resolveCatalogPolicyPricing({
      productId: 'prod-1',
      slug: 'goku-statue',
      name: 'Goku Kamehameha Statue',
      categorySlug: 'anime-figures',
      baseMaterial: 'PLA+',
      sellingPricePaise: 45_000,
      mrpPaise: 56_000,
      discountPercent: 20,
      isAutoPriced: true,
      priceOverridePaise: null,
      isAvailable: true,
      variants: [],
    });

    expect(res.kind).toBe('size_tiers');
    expect(res.sellingPricePaise).toBe(89_900);
    expect(res.sizes).toEqual(['8 cm', '10 cm', '15 cm']);
    expect(res.variantOptions.map((v) => ({ size: v.sizeLabel, price: v.price }))).toEqual([
      { size: '8 cm', price: 899 },
      { size: '10 cm', price: 1099 },
      { size: '15 cm', price: 1600 },
    ]);
  });

  it('assigns flat ₹1599 and zero variants to both Lamps & Lighting and lamp-titled items in other categories', () => {
    const lightingLamp = resolveCatalogPolicyPricing({
      productId: 'prod-2',
      slug: 'twister-lamp',
      name: 'Twister Lamp',
      categorySlug: 'lamps-lighting',
      baseMaterial: 'PLA+',
      sellingPricePaise: 95_000,
      mrpPaise: 120_000,
      discountPercent: 21,
      isAutoPriced: true,
      priceOverridePaise: null,
      isAvailable: true,
      variants: [{ sku: 'OLD', sizeLabel: '130g', colorName: 'Obsidian Black', colorHex: '#18181B', material: 'PLA+', sellingPricePaise: 65_000, priceDeltaPaise: 0, estimatedFilamentG: 130, estimatedPrintTimeMin: 120, inStock: true }],
    });
    expect(lightingLamp.kind).toBe('lamp');
    expect(lightingLamp.sellingPricePaise).toBe(LAMP_FLAT_PRICE_PAISE);
    expect(lightingLamp.sizes).toEqual(['Standard']);
    expect(lightingLamp.variantOptions).toEqual([]);

    const misclassifiedLamp = resolveCatalogPolicyPricing({
      productId: 'prod-3',
      slug: 'luffy-lampara',
      name: 'Lámpara de sombra Luffy Gear 5',
      categorySlug: 'anime-figures',
      baseMaterial: 'PLA+',
      sellingPricePaise: 45_000,
      mrpPaise: 56_000,
      discountPercent: 20,
      isAutoPriced: true,
      priceOverridePaise: null,
      isAvailable: true,
      variants: [],
    });
    expect(misclassifiedLamp.kind).toBe('lamp');
    expect(misclassifiedLamp.sellingPricePaise).toBe(159_900);
    expect(misclassifiedLamp.variantOptions).toEqual([]);
  });

  it('preserves existing pricing on keychains and admin manual overrides', () => {
    const keychain = resolveCatalogPolicyPricing({
      productId: 'prod-4',
      slug: 'dragon-keychain',
      name: 'Dragon Keychain',
      categorySlug: 'keychains',
      baseMaterial: 'PLA+',
      sellingPricePaise: 14_900,
      mrpPaise: 19_900,
      discountPercent: 25,
      isAutoPriced: true,
      priceOverridePaise: null,
      isAvailable: true,
      variants: [],
    });
    expect(keychain.kind).toBe('keychain');
    expect(keychain.sellingPricePaise).toBe(14_900);

    const manualOverride = resolveCatalogPolicyPricing({
      productId: 'prod-5',
      slug: 'custom-figure',
      name: 'Custom Figure',
      categorySlug: 'anime-figures',
      baseMaterial: 'PLA+',
      sellingPricePaise: 250_000,
      mrpPaise: 300_000,
      discountPercent: 17,
      isAutoPriced: false,
      priceOverridePaise: 250_000,
      isAvailable: true,
      variants: [],
    });
    expect(manualOverride.isManualOverride).toBe(true);
    expect(manualOverride.sellingPricePaise).toBe(250_000);
  });

  it('assigns Full Human Head Size and flat ₹1200 with no variants to helmets and wearable masks only', () => {
    const helmet = resolveCatalogPolicyPricing({
      productId: 'prod-helmet-1',
      slug: 'iron-man-helmet',
      name: 'Iron Man Helmet MK3/MK4/MK7/MK2',
      categorySlug: 'anime-figures',
      baseMaterial: 'PLA+',
      sellingPricePaise: 89_900,
      mrpPaise: 112_900,
      discountPercent: 20,
      isAutoPriced: true,
      priceOverridePaise: null,
      isAvailable: true,
      variants: [
        {
          sku: 'OLD-8CM',
          sizeLabel: '8 cm',
          colorName: 'Obsidian Black',
          colorHex: '#18181B',
          material: 'PLA+',
          sellingPricePaise: 89_900,
          priceDeltaPaise: 0,
          estimatedFilamentG: 180,
          estimatedPrintTimeMin: 120,
          inStock: true,
        },
      ],
    });
    expect(helmet.kind).toBe('helmet');
    expect(helmet.sellingPricePaise).toBe(HELMET_FLAT_PRICE_PAISE);
    expect(helmet.sizes).toEqual([HELMET_SIZE_LABEL]);
    expect(helmet.variantOptions).toEqual([]);

    const helmetLine = resolveAuthoritativeLinePricing({
      product: {
        name: 'Wearable DR DOOM Mask – Cosplay |Avengers',
        sellingPricePaise: 89_900,
        mrpPaise: 112_900,
        isAutoPriced: true,
        priceOverridePaise: null,
        category: { slug: 'anime-figures' },
      },
      requestedSizeLabel: '15 cm',
    });
    expect(helmetLine.unitSellingPaise).toBe(120_000);
    expect(helmetLine.resolvedSizeLabel).toBe('Full Human Head Size');

    const stand = resolveCatalogPolicyPricing({
      productId: 'prod-stand-1',
      slug: 'venom-helmet-stand',
      name: 'Venom - Helmet Stand | Display Base',
      categorySlug: 'anime-figures',
      baseMaterial: 'PLA+',
      sellingPricePaise: 89_900,
      mrpPaise: 112_900,
      discountPercent: 20,
      isAutoPriced: true,
      priceOverridePaise: null,
      isAvailable: true,
      variants: [],
    });
    expect(stand.kind).toBe('size_tiers');
  });

  it('computes authoritative cart/order line pricing for 8 cm, 10 cm, 15 cm, and lamps', () => {
    const figureProduct = {
      name: 'Spider-Man Action Figure',
      sellingPricePaise: 45_000,
      mrpPaise: 56_000,
      isAutoPriced: true,
      priceOverridePaise: null,
      category: { slug: 'anime-figures' },
    };

    expect(
      resolveAuthoritativeLinePricing({
        product: figureProduct,
        requestedSizeLabel: '8 cm',
      })
    ).toMatchObject({ unitSellingPaise: 89_900, resolvedSizeLabel: '8 cm' });

    expect(
      resolveAuthoritativeLinePricing({
        product: figureProduct,
        requestedSizeLabel: '10 cm',
      })
    ).toMatchObject({ unitSellingPaise: 109_900, resolvedSizeLabel: '10 cm' });

    expect(
      resolveAuthoritativeLinePricing({
        product: figureProduct,
        requestedSizeLabel: '15 cm',
      })
    ).toMatchObject({ unitSellingPaise: 160_000, resolvedSizeLabel: '15 cm' });

    expect(
      resolveAuthoritativeLinePricing({
        product: {
          name: 'OrbiFlora - A 100% Printable Lamp',
          sellingPricePaise: 45_000,
          mrpPaise: 56_000,
          isAutoPriced: true,
          priceOverridePaise: null,
          category: { slug: 'figurines' },
        },
        requestedSizeLabel: '15 cm',
      })
    ).toMatchObject({ unitSellingPaise: 159_900, resolvedSizeLabel: 'Standard' });
  });

  it('ranks theme-matched similar products first for Marvel figures, lamps, and keychains', () => {
    const marvelAnchor = {
      id: 'anchor-1',
      name: 'Iron Man Mark 85 Action Figure',
      tags: ['marvel', 'avengers'],
      category: { slug: 'anime-figures' },
    };
    const marvelRanked = rankSimilarCandidates(marvelAnchor, [
      { id: 'vase', name: 'Geometric Vase', tags: ['decor'], externalPrintsCount: 500, category: { slug: 'home-decor' } },
      { id: 'naruto', name: 'Naruto Bust Figure', tags: ['anime'], externalPrintsCount: 800, category: { slug: 'anime-figures' } },
      { id: 'spidey', name: 'Spider-Man Marvel Action Figure', tags: ['marvel'], externalPrintsCount: 200, category: { slug: 'anime-figures' } },
      { id: 'doom', name: 'Doctor Doom Avengers Figurine', tags: ['marvel'], externalPrintsCount: 300, category: { slug: 'figurines' } },
    ]);
    expect(marvelRanked.slice(0, 2).map((p) => p.id)).toEqual(
      expect.arrayContaining(['spidey', 'doom'])
    );

    const lampProfile = extractSimilarityProfile({
      name: 'OrbiFlora - A 100% Printable Lamp',
      tags: [],
      categorySlug: 'figurines',
    });
    expect(lampProfile.themes).toContain('lamp');

    const lampRanked = rankSimilarCandidates(
      { id: 'lamp-1', name: 'OrbiFlora Lamp', tags: [], category: { slug: 'figurines' } },
      [
        { id: 'fig-1', name: 'Buddha Figurine', tags: [], externalPrintsCount: 900, category: { slug: 'figurines' } },
        { id: 'lamp-2', name: 'Voronoi Table Lamp', tags: [], externalPrintsCount: 100, category: { slug: 'lamps-lighting' } },
      ]
    );
    expect(lampRanked[0].id).toBe('lamp-2');

    const keychainRanked = rankSimilarCandidates(
      { id: 'kc-1', name: 'Marvel Superhero Keychain', tags: ['keychain'], category: { slug: 'keychains' } },
      [
        { id: 'tray', name: 'Desk Tray', tags: [], externalPrintsCount: 500, category: { slug: 'desk-accessories' } },
        { id: 'kc-2', name: 'Dragon Mini Keychain', tags: ['keychain'], externalPrintsCount: 50, category: { slug: 'keychains' } },
      ]
    );
    expect(keychainRanked[0].id).toBe('kc-2');
  });
});
