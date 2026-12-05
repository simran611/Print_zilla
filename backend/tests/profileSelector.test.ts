import { describe, expect, it } from 'vitest';
import type { PricingRule } from '@prisma/client';
import type {
  MakerWorldDesignMetadata,
  MakerWorldPrintProfileSpec,
} from '../src/integrations/makerworld/types.js';
import { calculateProductPricing } from '../src/services/pricingEngine.js';
import {
  detectFunctionalFitModel,
  resolveMaterialsFromProfiles,
  selectPrimaryAndVariantProfiles,
} from '../src/services/profileSelector.js';

function makeRule(): PricingRule {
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
  };
}

describe('Phase 1: Intelligent Profile Selection, Materials & Functional-Fit', () => {
  it('excludes Base Only and Test Print profiles while keeping complete moon lamp profile as primary', () => {
    const profiles: MakerWorldPrintProfileSpec[] = [
      {
        profileId: '648963',
        title: 'Base Only. 0.2mm layer, 3 walls, 15% infill',
        estimatedFilamentGrams: 15,
        estimatedPrintTimeMinutes: 30,
        needsAms: false,
        filamentColors: ['#FFFFFF'],
        filamentTypes: ['PLA'],
      },
      {
        profileId: '32358',
        title: 'Test prints to assist in picking filaments and settings for Moon LED Lamp',
        estimatedFilamentGrams: 44,
        estimatedPrintTimeMinutes: 124,
        needsAms: false,
        filamentColors: ['#FFFFFF'],
        filamentTypes: ['PLA'],
      },
      {
        profileId: '27822',
        title: 'Variable layer height, 100% infill',
        estimatedFilamentGrams: 218,
        estimatedPrintTimeMinutes: 989,
        plateCount: 1,
        needsAms: false,
        filamentColors: ['#FFFFFF', '#B39B84'],
        filamentTypes: ['PLA'],
      },
    ];

    const res = selectPrimaryAndVariantProfiles(profiles, 'lamps-lighting');
    expect(res.primaryProfile?.profileId).toBe('27822');
    expect(res.validCustomerProfiles).toHaveLength(1);
    expect(res.excludedProfiles).toHaveLength(2);
  });

  it('prefers Standard profile over Jumbo Version as default while preserving Jumbo as a selectable variant', () => {
    const profiles: MakerWorldPrintProfileSpec[] = [
      {
        profileId: '764763',
        title: 'Jumbo Version',
        estimatedFilamentGrams: 788,
        estimatedPrintTimeMinutes: 2931,
        plateCount: 8,
        needsAms: false,
        filamentColors: ['#FCEAB1'],
        filamentTypes: ['PLA'],
      },
      {
        profileId: '764725',
        title: 'Standard Size Set with Full Ribs',
        estimatedFilamentGrams: 60,
        estimatedPrintTimeMinutes: 334,
        plateCount: 1,
        needsAms: false,
        filamentColors: ['#FCEAB1'],
        filamentTypes: ['PLA'],
      },
      {
        profileId: '764745',
        title: 'Standard Size Set with Split Ribs',
        estimatedFilamentGrams: 66,
        estimatedPrintTimeMinutes: 357,
        plateCount: 1,
        needsAms: false,
        filamentColors: ['#FCEAB1'],
        filamentTypes: ['PLA'],
      },
    ];

    const res = selectPrimaryAndVariantProfiles(profiles, 'figurines');
    expect(res.primaryProfile?.profileId).toBe('764725');
    expect(res.validCustomerProfiles).toHaveLength(3);
    expect(
      res.validCustomerProfiles.some((v) => v.profile.profileId === '764763')
    ).toBe(true);

    const rule = makeRule();
    const standardPrice = calculateProductPricing({
      filamentGrams: res.primaryProfile?.estimatedFilamentGrams,
      printTimeMinutes: res.primaryProfile?.estimatedPrintTimeMinutes,
      rule,
    });
    const jumboPrice = calculateProductPricing({
      filamentGrams: 788,
      printTimeMinutes: 2931,
      rule,
    });
    expect(standardPrice.finalSellingPaise).toBeLessThan(120000);
    expect(jumboPrice.finalSellingPaise).toBe(878000);
  });

  it('flags suspiciously low filament weight on lamps without fabricating specs', () => {
    const res = selectPrimaryAndVariantProfiles(
      [
        {
          profileId: '4162579',
          title: '0.2mm layer, 2 walls, 10% infill',
          estimatedFilamentGrams: 13,
          estimatedPrintTimeMinutes: 66,
          plateCount: 3,
          needsAms: false,
          filamentColors: ['#FFFFFF'],
          filamentTypes: ['TPU', 'PLA'],
        },
      ],
      'lamps-lighting'
    );

    expect(res.suspiciousSpecNote).toMatch(/13g/i);
    const mat = resolveMaterialsFromProfiles(
      res.primaryProfile,
      res.validCustomerProfiles,
      'lamps-lighting'
    );
    expect(mat.compatibleMaterials).toEqual(['TPU', 'PLA+']);
    expect(mat.materialCostMultiplier).toBeGreaterThan(1.0);
  });

  it('detects PETG/TPU materials accurately and marks functional-fit models', () => {
    const petgMat = resolveMaterialsFromProfiles(
      {
        profileId: 'p1',
        title: 'Standard',
        estimatedFilamentGrams: 90,
        estimatedPrintTimeMinutes: 120,
        needsAms: false,
        filamentColors: ['#000000'],
        filamentTypes: ['PETG'],
      },
      [],
      'desk-accessories'
    );
    expect(petgMat.baseMaterial).toBe('PETG Translucent');
    expect(petgMat.materialCostMultiplier).toBe(1.15);

    const drawerModel = {
      title: 'Under Desk Drawer with Keyboard Tray',
      categories: ['Organizers'],
      tags: ['drawer', 'desk'],
    } as unknown as MakerWorldDesignMetadata;
    expect(detectFunctionalFitModel(drawerModel, 'desk-accessories')).toBe(true);

    const statueModel = {
      title: 'Modern Black Cat Art',
      categories: ['Sculptures'],
      tags: ['cat', 'art'],
    } as unknown as MakerWorldDesignMetadata;
    expect(detectFunctionalFitModel(statueModel, 'figurines')).toBe(false);
  });
});
