import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { CATEGORY_IMAGES_BY_SLUG } from '../src/config/categoryImages.js';

const prisma = new PrismaClient();

const INITIAL_CATEGORIES = [
  {
    slug: 'figurines',
    name: 'Figurines',
    description: 'Collector-grade resin & silk PLA character sculptures',
    makerworldCategoryMap: ['Art', 'Characters', 'Sculptures', '3D Prints'],
    displayOrder: 1,
  },
  {
    slug: 'lamps-lighting',
    name: 'Lamps & Lighting',
    description: 'Warm architectural Voronoi, moon & ambient lamps',
    makerworldCategoryMap: ['Lighting', 'Lamps', 'Home Lighting'],
    displayOrder: 2,
  },
  {
    slug: 'portraits',
    name: 'Portraits',
    description: 'Backlit custom 3D lithophanes & relief busts',
    makerworldCategoryMap: ['Lithophanes', 'Portraits', 'Photo Frames'],
    displayOrder: 3,
  },
  {
    slug: 'miniatures',
    name: 'Miniatures',
    description: 'Ultra-high-resolution 8K resin tabletop & display pieces',
    makerworldCategoryMap: ['Miniatures', 'Tabletop', 'Board Games', 'RPG'],
    displayOrder: 4,
  },
  {
    slug: 'home-decor',
    name: 'Home Decor',
    description: 'Sculptural spiral vases, wall geometry & planters',
    makerworldCategoryMap: ['Household', 'Home Decor', 'Vases', 'Planters'],
    displayOrder: 5,
  },
  {
    slug: 'keychains',
    name: 'Keychains',
    description: 'Articulated pocket collectibles & custom name tags',
    makerworldCategoryMap: ['Keychains', 'Accessories', 'Fashion'],
    displayOrder: 6,
  },
  {
    slug: 'desk-accessories',
    name: 'Desk Accessories',
    description: 'Modular organizers, headphone stands & cable docks',
    makerworldCategoryMap: ['Office', 'Organizers', 'Desk', 'Gadgets'],
    displayOrder: 7,
  },
  {
    slug: 'toys',
    name: 'Toys',
    description: 'Precision flexi-prints, puzzle cubes & kinetic gear toys',
    makerworldCategoryMap: ['Toys & Games', 'Fidgets', 'Puzzles'],
    displayOrder: 8,
  },
  {
    slug: 'animals',
    name: 'Animals',
    description: 'Articulated wildlife & faceted geometric creatures',
    makerworldCategoryMap: ['Animals', 'Pets', 'Creatures'],
    displayOrder: 9,
  },
  {
    slug: 'couple-gifts',
    name: 'Couple Gifts',
    description: 'Minimalist embrace sculptures & keepsake frames',
    makerworldCategoryMap: ['Gifts', 'Wedding', 'Anniversary'],
    displayOrder: 10,
  },
  {
    slug: 'personalized-gifts',
    name: 'Personalized Gifts',
    description: 'Engraved monograms, custom dates & bespoke keepsakes',
    makerworldCategoryMap: ['Customizable', 'Signs', 'Nameplates'],
    displayOrder: 11,
  },
  {
    slug: 'architectural',
    name: 'More & Custom',
    description: 'Architectural scale models, prototypes & bespoke editions',
    makerworldCategoryMap: ['Architecture', 'Models', 'Hobby & DIY'],
    displayOrder: 12,
  },
];

async function seed() {
  console.log('Seeding Print Zilla categories...');
  const categoryBySlug = new Map<string, string>();

  for (const cat of INITIAL_CATEGORIES) {
    const imageUrl = CATEGORY_IMAGES_BY_SLUG[cat.slug] ?? null;
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        imageUrl,
        makerworldCategoryMap: cat.makerworldCategoryMap,
        displayOrder: cat.displayOrder,
        isActive: true,
      },
      create: {
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        imageUrl,
        makerworldCategoryMap: cat.makerworldCategoryMap,
        displayOrder: cat.displayOrder,
        isActive: true,
      },
    });
    categoryBySlug.set(cat.slug, record.id);
  }

  console.log('Seeding default global and category pricing rules...');

  const existingGlobalRule = await prisma.pricingRule.findFirst({
    where: { isDefaultGlobal: true, categoryId: null },
  });

  if (!existingGlobalRule) {
    await prisma.pricingRule.create({
      data: {
        name: 'Global Default — PLA+ Studio Standard',
        categoryId: null,
        filamentCostPerKgPaise: 140000, // ₹1,400 / kg
        wasteFactorPercent: 12.0,
        machineHourlyRatePaise: 4500, // ₹45 / hr depreciation & maintenance
        electricityKwhRatePaise: 900, // ₹9 / kWh
        printerWattageWatts: 160,
        laborBasePaise: 6000, // ₹60 handling & QC
        laborPerHourPaise: 2500, // ₹25 / print-hr monitoring/finishing
        packagingCostPaise: 4500, // ₹45 foam-cradled box
        targetMarginPercent: 45.0,
        mrpMarkupPercent: 25.0,
        minSellingPricePaise: 29900, // ₹299 minimum selling price
        roundingStepPaise: 1000, // round to nearest ₹10
        fallbackFilamentG: 90.0,
        fallbackPrintTimeMin: 180,
        isDefaultGlobal: true,
        isActive: true,
      },
    });
  }

  const miniaturesCategoryId = categoryBySlug.get('miniatures');
  if (miniaturesCategoryId) {
    await prisma.pricingRule.upsert({
      where: { categoryId: miniaturesCategoryId },
      update: {},
      create: {
        name: 'Miniatures — 8K Tough Resin Override',
        categoryId: miniaturesCategoryId,
        filamentCostPerKgPaise: 320000, // ₹3,200 / L resin
        wasteFactorPercent: 18.0,
        machineHourlyRatePaise: 7000, // ₹70 / hr resin printer + FEP/IPA
        electricityKwhRatePaise: 900,
        printerWattageWatts: 120,
        laborBasePaise: 9500, // ₹95 washing + UV curing + support removal
        laborPerHourPaise: 3000,
        packagingCostPaise: 5500,
        targetMarginPercent: 50.0,
        mrpMarkupPercent: 25.0,
        minSellingPricePaise: 44900,
        roundingStepPaise: 1000,
        fallbackFilamentG: 45.0,
        fallbackPrintTimeMin: 240,
        isDefaultGlobal: false,
        isActive: true,
      },
    });
  }

  const lampsCategoryId = categoryBySlug.get('lamps-lighting');
  if (lampsCategoryId) {
    await prisma.pricingRule.upsert({
      where: { categoryId: lampsCategoryId },
      update: {},
      create: {
        name: 'Lamps & Lighting — LED Kit Included Override',
        categoryId: lampsCategoryId,
        filamentCostPerKgPaise: 160000,
        wasteFactorPercent: 12.0,
        machineHourlyRatePaise: 5000,
        electricityKwhRatePaise: 900,
        printerWattageWatts: 180,
        laborBasePaise: 11000, // includes LED core assembly & electrical test
        laborPerHourPaise: 2500,
        packagingCostPaise: 18000, // ₹180 includes LED puck/cord + protective box
        targetMarginPercent: 45.0,
        mrpMarkupPercent: 28.0,
        minSellingPricePaise: 99900,
        roundingStepPaise: 1000,
        fallbackFilamentG: 190.0,
        fallbackPrintTimeMin: 420,
        isDefaultGlobal: false,
        isActive: true,
      },
    });
  }

  console.log('Seed complete: 12 categories and pricing rules ready (no fake products added).');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
