import { describe, expect, it } from 'vitest';
import type { PricingRule } from '@prisma/client';
import type { MakerWorldDesignMetadata } from '../src/integrations/makerworld/types.js';
import { buildProductDescription } from '../src/services/descriptionGenerator.js';
import { verifyCommercialLicense } from '../src/services/licenseVerifier.js';
import { extractSpecsFromStoredRawPayload } from '../src/services/makerworldSpecExtractor.js';
import {
  PRICE_PER_GRAM_PAISE,
  calculateProductPricing,
  calculateWeightBasedPricePaise,
} from '../src/services/pricingEngine.js';
import { buildWeightOptionTiers } from '../src/services/variantSyncService.js';

function makeModel(overrides: Partial<MakerWorldDesignMetadata> = {}): MakerWorldDesignMetadata {
  return {
    providerSource: 'fetchlayer',
    makerworldModelId: '1001',
    makerworldUrl: 'https://makerworld.com/en/models/1001',
    title: 'Geometric Spiral Desk Lamp',
    creatorName: 'AtelierDesigner',
    categories: ['Lighting'],
    tags: ['lamp', 'voronoi'],
    imageUrls: ['https://makerworld.bblmw.com/1.jpg'],
    licenseType: 'CC0',
    originalsCount: 0,
    hasContest: false,
    isExclusiveProgram: false,
    isPrintable: true,
    downloadsCount: 250,
    likesCount: 80,
    printsCount: 40,
    ratingAvg: 4.8,
    printProfiles: [],
    providerNotes: [],
    rawPayload: {},
    ...overrides,
  };
}

function makeRule(overrides: Partial<PricingRule> = {}): PricingRule {
  return {
    id: 'rule-global',
    name: 'Global Default',
    categoryId: null,
    filamentCostPerKgPaise: 140000,
    wasteFactorPercent: 12 as unknown as PricingRule['wasteFactorPercent'],
    machineHourlyRatePaise: 4500,
    electricityKwhRatePaise: 900,
    printerWattageWatts: 160,
    laborBasePaise: 6000,
    laborPerHourPaise: 2500,
    packagingCostPaise: 4500,
    targetMarginPercent: 45 as unknown as PricingRule['targetMarginPercent'],
    mrpMarkupPercent: 25 as unknown as PricingRule['mrpMarkupPercent'],
    minSellingPricePaise: 29900,
    roundingStepPaise: 1000,
    fallbackFilamentG: 90 as unknown as PricingRule['fallbackFilamentG'],
    fallbackPrintTimeMin: 180,
    isDefaultGlobal: true,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('Commercial Licensing Verifier & Media Separation', () => {
  it('handles CC0 cleanly without mandatory attribution or inferred version', () => {
    const cc0 = verifyCommercialLicense(makeModel({ licenseType: 'CC0' }));
    expect(cc0.status).toBe('VERIFIED');
    expect(cc0.shouldAutoPublishCommercial).toBe(true);
    expect(cc0.attributionRequired).toBe(false);
    expect(cc0.isPublicDomainCc0).toBe(true);
    expect(cc0.canonicalLicenseName).toBeNull();
    expect(cc0.licenseDeedUrl).toBeNull();
    expect(cc0.evidence.reason).toMatch(/without mandatory attribution/i);
    expect(cc0.imageRightsStatus).toBe('PENDING_REVIEW');
    expect(cc0.descriptionRightsStatus).toBe('PENDING_REVIEW');

    const cc0Explicit = verifyCommercialLicense(makeModel({ licenseType: 'CC0 1.0' }));
    expect(cc0Explicit.canonicalLicenseName).toBe(
      'CC0 1.0 Universal (Public Domain Dedication)'
    );
    expect(cc0Explicit.licenseDeedUrl).toBe(
      'https://creativecommons.org/publicdomain/zero/1.0/'
    );
  });

  it('handles CC BY shorthand without version inference and explicit CC BY 4.0 with deed link', () => {
    const shorthandBy = verifyCommercialLicense(makeModel({ licenseType: 'BY' }));
    expect(shorthandBy.status).toBe('VERIFIED');
    expect(shorthandBy.shouldAutoPublishCommercial).toBe(true);
    expect(shorthandBy.attributionRequired).toBe(true);
    expect(shorthandBy.canonicalLicenseName).toBeNull();
    expect(shorthandBy.licenseDeedUrl).toBeNull();

    const explicitBy4 = verifyCommercialLicense(makeModel({ licenseType: 'CC BY 4.0' }));
    expect(explicitBy4.status).toBe('VERIFIED');
    expect(explicitBy4.attributionRequired).toBe(true);
    expect(explicitBy4.canonicalLicenseName).toBe(
      'Creative Commons Attribution 4.0 International (CC BY 4.0)'
    );
    expect(explicitBy4.licenseDeedUrl).toBe('https://creativecommons.org/licenses/by/4.0/');
  });

  it('holds BY-SA and BY-ND licenses for review instead of auto-publishing', () => {
    const bySa = verifyCommercialLicense(makeModel({ licenseType: 'BY-SA' }));
    expect(bySa.status).toBe('UNCERTAIN');
    expect(bySa.shouldAutoPublishCommercial).toBe(false);
    expect(bySa.allowsCommercial).toBe(false);

    const ccBySa4 = verifyCommercialLicense(makeModel({ licenseType: 'CC BY-SA 4.0' }));
    expect(ccBySa4.status).toBe('UNCERTAIN');
    expect(ccBySa4.shouldAutoPublishCommercial).toBe(false);

    const byNd = verifyCommercialLicense(makeModel({ licenseType: 'BY-ND' }));
    expect(byNd.status).toBe('UNCERTAIN');
    expect(byNd.shouldAutoPublishCommercial).toBe(false);
  });

  it('prohibits Standard Digital File License, BY-NC variants, Exclusive, and restrictive notes', () => {
    const std = verifyCommercialLicense(
      makeModel({ licenseType: 'Standard Digital File License' })
    );
    expect(std.status).toBe('PROHIBITED');
    expect(std.shouldAutoPublishCommercial).toBe(false);

    const nc = verifyCommercialLicense(makeModel({ licenseType: 'BY-NC-SA' }));
    expect(nc.status).toBe('PROHIBITED');

    const excl = verifyCommercialLicense(
      makeModel({ licenseType: 'CC0', isExclusiveProgram: true })
    );
    expect(excl.status).toBe('PROHIBITED');

    const noteProhibited = verifyCommercialLicense(
      makeModel({ licenseType: 'BY', licenseNote: 'Personal use only, not for resale' })
    );
    expect(noteProhibited.status).toBe('PROHIBITED');
  });

  it('holds custom non-empty licenseNote, unknown licenses, remix originals, and contest models', () => {
    const customNote = verifyCommercialLicense(
      makeModel({ licenseType: 'CC0', licenseNote: 'Contact me via Patreon before selling' })
    );
    expect(customNote.status).toBe('UNCERTAIN');
    expect(customNote.shouldAutoPublishCommercial).toBe(false);

    const unk = verifyCommercialLicense(makeModel({ licenseType: 'UNKNOWN' }));
    expect(unk.status).toBe('UNCERTAIN');
    expect(unk.shouldAutoPublishCommercial).toBe(false);

    const blank = verifyCommercialLicense(makeModel({ licenseType: '' }));
    expect(blank.status).toBe('UNCERTAIN');

    const remix = verifyCommercialLicense(makeModel({ licenseType: 'CC0', originalsCount: 1 }));
    expect(remix.status).toBe('UNCERTAIN');
    expect(remix.evidence.reason).toMatch(/remix/i);

    const contest = verifyCommercialLicense(makeModel({ licenseType: 'BY', hasContest: true }));
    expect(contest.status).toBe('UNCERTAIN');
    expect(contest.evidence.reason).toMatch(/contest/i);
  });

  it('detects trademarked terms inside description, title, and tags', () => {
    const descIp = verifyCommercialLicense(
      makeModel({
        licenseType: 'CC0',
        title: 'Clean Desk Stand',
        tags: ['stand', 'organizer'],
        description: '<p>Great miniature stand for your Star Wars Darth Vader helmet.</p>',
      })
    );
    expect(descIp.status).toBe('UNCERTAIN');
    expect(descIp.shouldAutoPublishCommercial).toBe(false);
    expect(descIp.evidence.trademarkMatches).toContain('star wars');
    expect(descIp.evidence.trademarkMatches).toContain('darth vader');
  });

  it('filters only isRealLifePhoto=false under renders_only policy and keeps imageRightsStatus PENDING_REVIEW without explicit image license proof', () => {
    const res = verifyCommercialLicense(
      makeModel({
        licenseType: 'CC0',
        imageCandidates: [
          { url: 'https://mw/render-1.png', sourceScope: 'model_gallery', isRealLifePhoto: false },
          { url: 'https://mw/photo-2.jpg', sourceScope: 'model_gallery', isRealLifePhoto: true },
          { url: 'https://mw/profile-3.png', sourceScope: 'print_profile', isRealLifePhoto: false },
        ],
      }),
      { autoImagePolicy: 'renders_only' }
    );

    expect(res.status).toBe('VERIFIED');
    expect(res.imagePolicy.selectedRenderUrls).toEqual(['https://mw/render-1.png']);
    expect(res.imagePolicy.rejectedCandidatesCount).toBe(2);
    expect(res.imageRightsStatus).toBe('PENDING_REVIEW');
  });

  it('assigns OWNER_APPROVED only to eligible renders_only gallery renders when allowOwnerApprovedMedia=true', () => {
    const approved = verifyCommercialLicense(
      makeModel({
        licenseType: 'CC0',
        imageCandidates: [
          { url: 'https://mw/render-1.png', sourceScope: 'model_gallery', isRealLifePhoto: false },
          { url: 'https://mw/photo-2.jpg', sourceScope: 'model_gallery', isRealLifePhoto: true },
          { url: 'https://mw/profile-3.png', sourceScope: 'print_profile', isRealLifePhoto: false },
        ],
      }),
      { autoImagePolicy: 'renders_only', allowOwnerApprovedMedia: true }
    );

    expect(approved.status).toBe('VERIFIED');
    expect(approved.shouldAutoPublishCommercial).toBe(true);
    expect(approved.imageRightsStatus).toBe('OWNER_APPROVED');
    expect(approved.imagePolicy.selectedRenderUrls).toEqual(['https://mw/render-1.png']);

    const photosOnly = verifyCommercialLicense(
      makeModel({
        licenseType: 'BY',
        imageCandidates: [
          { url: 'https://mw/photo-2.jpg', sourceScope: 'model_gallery', isRealLifePhoto: true },
        ],
      }),
      { autoImagePolicy: 'renders_only', allowOwnerApprovedMedia: true }
    );
    expect(photosOnly.imageRightsStatus).toBe('PENDING_REVIEW');
    expect(photosOnly.imagePolicy.selectedRenderUrls).toEqual([]);

    const bySa = verifyCommercialLicense(
      makeModel({
        licenseType: 'BY-SA',
        imageCandidates: [
          { url: 'https://mw/render-1.png', sourceScope: 'model_gallery', isRealLifePhoto: false },
        ],
      }),
      { autoImagePolicy: 'renders_only', allowOwnerApprovedMedia: true }
    );
    expect(bySa.status).toBe('UNCERTAIN');
    expect(bySa.shouldAutoPublishCommercial).toBe(false);
  });
});

describe('Generated Original Descriptions & Pricing Engine', () => {
  it('generates Print Zilla factual copy instead of copying creator HTML when description rights are unverified', () => {
    const model = makeModel({
      title: 'Hex Desk Tray',
      description: 'Buy me a coffee! Creator promo copy from MakerWorld.',
      licenseType: 'BY',
    });
    const desc = buildProductDescription({
      model,
      categoryName: 'Desk Accessories',
      baseMaterial: 'PLA+',
      primaryProfile: {
        profileId: 'p1',
        title: '0.2mm',
        estimatedFilamentGrams: 120,
        estimatedPrintTimeMinutes: 180,
        needsAms: false,
        filamentColors: [],
      },
      descriptionRightsVerified: false,
      attributionRequired: true,
    });

    expect(desc.descriptionSource).toBe('GENERATED_ORIGINAL');
    expect(desc.description).not.toContain('Buy me a coffee');
    expect(desc.description).toContain('Print Zilla Studio');
    expect(desc.description).toContain('AtelierDesigner');
  });

  it('calculates strict ₹5/gram weight-based prices (10g = ₹50, 73g = ₹365)', () => {
    const rule = makeRule();
    expect(PRICE_PER_GRAM_PAISE).toBe(500);
    expect(calculateWeightBasedPricePaise(10)).toBe(5000);

    const tenGram = calculateProductPricing({
      filamentGrams: 10,
      printTimeMinutes: 30,
      rule,
    });
    expect(tenGram.usedFallbackSpecs).toBe(false);
    expect(tenGram.needsSpecReview).toBe(false);
    expect(tenGram.specsSource).toBe('PROFILE');
    expect(tenGram.finalSellingPaise).toBe(5000);
    expect(tenGram.mrpPaise).toBeGreaterThanOrEqual(tenGram.finalSellingPaise);

    const tray = calculateProductPricing({
      filamentGrams: 73,
      printTimeMinutes: 120,
      rule,
    });
    expect(tray.finalSellingPaise).toBe(36500);

    const large = calculateProductPricing({
      filamentGrams: 280,
      printTimeMinutes: 480,
      rule,
    });
    expect(large.finalSellingPaise).toBe(140000);
    expect(large.finalSellingPaise).toBeGreaterThan(tenGram.finalSellingPaise);
    expect(large.calculatedCostPaise).toBe(
      large.materialCostPaise +
        large.machineElectricityPaise +
        large.laborCostPaise +
        large.packagingCostPaise
    );
  });

  it('extracts MakerWorld weight, nozzle, layer height, height/dimensions, and builds weight options', () => {
    const extracted = extractSpecsFromStoredRawPayload({
      model: {
        title: 'Under Desk Drawer 7.5cm height',
        description: '<p>Compact tray 120 x 80 x 75 mm</p>',
        printProfiles: [
          {
            profileId: 'p-1',
            title: 'Standard 0.2mm layer, 73g',
            nozzleDiameterMm: 0.4,
            layerHeightMm: '0.2',
            printTimeSeconds: 7200,
            filaments: [{ type: 'PLA', usedGrams: 73 }],
          },
        ],
      },
    });

    expect(extracted.estimatedFilamentGrams).toBe(73);
    expect(extracted.nozzleDiameterMm).toBe(0.4);
    expect(extracted.layerHeightMm).toBe(0.2);
    expect(extracted.heightMm).toBe(75);
    expect(extracted.dimensionsText).toBe('120 × 80 × 75 mm');

    const tiers = buildWeightOptionTiers(73);
    expect(tiers).toContain(50);
    expect(tiers).toContain(60);
    expect(tiers).toContain(73);
  });

  it('flags needsSpecReview and uses fallback estimates when profile specs are missing', () => {
    const rule = makeRule();
    const res = calculateProductPricing({
      filamentGrams: null,
      printTimeMinutes: undefined,
      rule,
    });

    expect(res.usedFallbackSpecs).toBe(true);
    expect(res.needsSpecReview).toBe(true);
    expect(res.specsSource).toBe('CATEGORY_FALLBACK');
    expect(res.effectiveFilamentGrams).toBe(90);
    expect(res.effectivePrintTimeMinutes).toBe(180);
  });

  it('preserves admin manual priceOverridePaise over calculated price', () => {
    const rule = makeRule();
    const res = calculateProductPricing({
      filamentGrams: 100,
      printTimeMinutes: 180,
      rule,
      priceOverridePaise: 149900,
    });

    expect(res.finalSellingPaise).toBe(149900);
    expect(res.mrpPaise).toBeGreaterThanOrEqual(149900);
  });
});
