import fs from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { Prisma, PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { resolveCategoryImage } from '../config/categoryImages.js';
import type { AppEnv } from '../config/env.js';
import { isFirestoreEnabledForEnv } from '../db/firestore.js';
import { FetchLayerMakerWorldProvider } from '../integrations/makerworld/fetchlayer.provider.js';
import type { IMakerWorldProvider } from '../integrations/makerworld/types.js';
import { AppError } from '../middleware/errorHandler.js';
import { runMakerWorldSync } from '../services/catalogSyncService.js';
import { estimateDeliveryForPinCode } from '../services/commerceFeatures.js';
import {
  incrementFirestoreProductReviewHelpful,
  listFirestoreProductReviews,
  upsertFirestoreProductReview,
} from '../services/firestoreStore.js';
import {
  getImageStorageDir,
  mimeFromStorageKey,
  recoverMissingProductImage,
} from '../services/imageCacheService.js';
import {
  buildNotificationGatewayFromEnv,
  notifyStudioAdmins,
} from '../services/notificationService.js';
import { extractGalleryUrlsFromRawPayload } from '../services/galleryExtractor.js';
import { isSafeExternalHttpUrl } from '../services/pipelineGuard.js';
import { resolveCatalogPolicyPricing } from '../services/sizePricingPolicy.js';
import {
  buildSimilarityKeywordWhere,
  extractSimilarityProfile,
  rankSimilarCandidates,
} from '../services/similarProducts.js';
import { enforceRateLimit } from '../middleware/rateLimit.js';
import { getOptionalAuthUser, requireActiveSession } from '../utils/auth.js';
import {
  invalidateAllCatalogCaches,
  MediaByteCache,
  registerCatalogCache,
  TtlLruCache,
} from '../utils/responseCache.js';

const queryProductsSchema = z.object({
  q: z.string().optional(),
  category: z.string().optional(),
  section: z.string().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  materials: z.string().optional(),
  colors: z.string().optional(),
  sizes: z.string().optional(),
  customizableOnly: z.enum(['true', 'false']).optional(),
  inStockOnly: z.enum(['true', 'false']).optional(),
  sort: z
    .enum(['popular', 'rating', 'price-asc', 'price-desc', 'newest', 'discount'])
    .optional()
    .default('popular'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
});

const PRODUCT_SERIALIZE_INCLUDE = {
  category: {
    select: {
      id: true,
      slug: true,
      name: true,
    },
  },
  images: {
    where: { deletedAt: null },
    select: {
      id: true,
      sourceUrl: true,
      cdnUrl: true,
      cacheStatus: true,
      rightsStatus: true,
      sortOrder: true,
      isPrimary: true,
    },
  },
  variants: {
    select: {
      sku: true,
      sizeLabel: true,
      colorName: true,
      colorHex: true,
      material: true,
      sellingPricePaise: true,
      priceDeltaPaise: true,
      estimatedFilamentG: true,
      estimatedPrintTimeMin: true,
      inStock: true,
      stockCount: true,
    },
  },
  makerworldRef: {
    select: {
      providerSource: true,
      creatorName: true,
      creatorUrl: true,
      designTitle: true,
      makerworldUrl: true,
      licenseType: true,
      canonicalLicenseName: true,
      licenseDeedUrl: true,
      estimatedFilamentG: true,
      estimatedPrintTimeMin: true,
      nozzleDiameterMm: true,
      layerHeightMm: true,
      heightMm: true,
      dimensionsText: true,
    },
  },
} satisfies Prisma.ProductInclude;

type ProductWithRelations = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_SERIALIZE_INCLUDE;
}>;

type SerializedReviewRow = {
  id: string;
  rating: number;
  title: string;
  comment: string;
  variantLabel: string | null;
  photoUrls?: string[];
  helpfulCount?: number;
  isVerifiedPurchase: boolean;
  createdAt: Date;
  user: { fullName: string };
};

type SerializedQuestionRow = {
  id: string;
  askerName: string;
  question: string;
  answer: string | null;
  answeredBy: string | null;
  answeredAt: Date | null;
  helpfulCount: number;
  createdAt: Date;
};

function isMakerWorldCdnUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'makerworld.bblmw.com' || parsed.hostname.endsWith('.bblmw.com'))
    );
  } catch {
    return false;
  }
}

export function optimizeMakerWorldImageUrl(rawUrl: string, width = 480): string {
  try {
    const parsed = new URL(rawUrl);
    if (!isMakerWorldCdnUrl(rawUrl) || parsed.search) {
      return rawUrl;
    }
    // Aliyun OSS on makerworld.bblmw.com converts multi-MB PNGs into ~35 KB WebP thumbnails.
    parsed.search = `?x-oss-process=image/resize,w_${width}/format,webp`;
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function resolvePublicImageUrl(
  img: {
    sourceUrl: string;
    cdnUrl: string | null;
    cacheStatus: string;
    rightsStatus?: string;
  },
  width: number
): string {
  if (
    img.rightsStatus !== 'STUDIO_CREATED' &&
    img.sourceUrl &&
    isMakerWorldCdnUrl(img.sourceUrl)
  ) {
    return optimizeMakerWorldImageUrl(img.sourceUrl, width);
  }
  return img.cacheStatus === 'CACHED' && img.cdnUrl ? img.cdnUrl : img.sourceUrl;
}

function serializeProduct(
  p: ProductWithRelations,
  compact = false,
  reviews: SerializedReviewRow[] = [],
  questions: SerializedQuestionRow[] = [],
  extraDetailImageUrls: string[] = []
) {
  const approvedImages = p.images.filter(
    (img) =>
      img.rightsStatus === 'VERIFIED' ||
      img.rightsStatus === 'STUDIO_CREATED' ||
      img.rightsStatus === 'OWNER_APPROVED'
  );
  const sortedImages = [...approvedImages].sort((a, b) => a.sortOrder - b.sortOrder);
  const imageWidth = compact ? 480 : 960;
  const resolvedPrimaryUrls = sortedImages.map((img) => resolvePublicImageUrl(img, imageWidth));
  let imageUrls = resolvedPrimaryUrls;
  if (!compact && extraDetailImageUrls.length > 0) {
    const merged = [...resolvedPrimaryUrls];
    const seenStems = new Set(
      resolvedPrimaryUrls.map((u, idx) => {
        const src = sortedImages[idx]?.sourceUrl || u;
        return src.split('?')[0].toLowerCase();
      })
    );
    for (const rawExtra of extraDetailImageUrls) {
      const stem = rawExtra.split('?')[0].toLowerCase();
      if (seenStems.has(stem)) continue;
      seenStems.add(stem);
      merged.push(optimizeMakerWorldImageUrl(rawExtra, imageWidth));
      if (merged.length >= 8) break;
    }
    imageUrls = merged;
  }
  const primaryImage = sortedImages[0];
  const fallbackImageUrl = primaryImage
    ? primaryImage.cdnUrl ?? primaryImage.sourceUrl
    : null;

  const policy = resolveCatalogPolicyPricing({
    productId: p.id,
    slug: p.slug,
    name: p.name,
    categorySlug: p.category.slug,
    baseMaterial: p.baseMaterial,
    sellingPricePaise: p.sellingPricePaise,
    mrpPaise: p.mrpPaise,
    discountPercent: p.discountPercent,
    isAutoPriced: p.isAutoPriced,
    priceOverridePaise: p.priceOverridePaise,
    isAvailable: p.isAvailable,
    variants: p.variants,
  });

  const colorMap = new Map<string, string>();
  for (const v of p.variants) {
    if (!colorMap.has(v.colorName)) {
      colorMap.set(v.colorName, v.colorHex);
    }
  }
  const colors = [...colorMap.entries()].map(([name, hex]) => ({ name, hex }));

  const badges: ('Bestseller' | 'New' | 'Customizable' | 'Limited')[] = [];
  if (p.isBestseller) badges.push('Bestseller');
  if (p.isNewArrival) badges.push('New');
  if (p.isCustomizable) badges.push('Customizable');

  const sections: ('trending' | 'bestsellers' | 'new-arrivals' | 'personalized' | 'under-500')[] = [];
  if (p.isFeaturedTrending) sections.push('trending');
  if (p.isBestseller) sections.push('bestsellers');
  if (p.isNewArrival) sections.push('new-arrivals');
  if (p.isCustomizable) sections.push('personalized');
  if (policy.sellingPricePaise <= 50000) sections.push('under-500');

  const filamentG = p.makerworldRef?.estimatedFilamentG
    ? Number(p.makerworldRef.estimatedFilamentG)
    : null;
  const printMin = p.makerworldRef?.estimatedPrintTimeMin ?? null;
  const nozzleMm = p.makerworldRef?.nozzleDiameterMm
    ? Number(p.makerworldRef.nozzleDiameterMm)
    : null;
  const layerMm = p.makerworldRef?.layerHeightMm
    ? Number(p.makerworldRef.layerHeightMm)
    : null;
  const heightMm = p.makerworldRef?.heightMm
    ? Number(p.makerworldRef.heightMm)
    : null;
  const dimensionsText = p.makerworldRef?.dimensionsText ?? null;
  const resolvedBaseWeightG = filamentG
    ? Math.round(filamentG)
    : Math.max(5, Math.round(policy.sellingPricePaise / 500));

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    shortDescription: p.shortDescription,
    description: compact ? p.shortDescription : p.description,
    categoryId: p.category.slug,
    categoryName: p.category.name,
    images: compact ? imageUrls.slice(0, 2) : imageUrls,
    fallbackImage: fallbackImageUrl,
    originalPrice: Math.round(policy.mrpPaise / 100),
    price: Math.round(policy.sellingPricePaise / 100),
    pricePerGramInr: 5,
    weightGrams: resolvedBaseWeightG,
    heightMm,
    nozzleDiameterMm: nozzleMm,
    layerHeightMm: layerMm,
    dimensionsText,
    discountPercent: policy.discountPercent,
    isAutoPriced: p.isAutoPriced,
    rating: p.reviewCount > 0 ? Number(p.ratingAvg) : 0,
    reviewCount: p.reviewCount,
    externalPrintsCount: p.externalPrintsCount,
    compatibleMaterials:
      p.compatibleMaterials.length > 0 ? p.compatibleMaterials : [p.baseMaterial],
    isFunctionalFit: p.isFunctionalFit,
    badges,
    sizes: policy.sizes,
    colors:
      colors.length > 0
        ? colors
        : [{ name: 'Obsidian Black', hex: '#18181B' }],
    variantOptions: compact ? undefined : policy.variantOptions,
    material: p.baseMaterial,
    customizable: p.isCustomizable,
    customizationHint: p.customizationHint ?? undefined,
    inStock:
      p.isAvailable !== false &&
      (policy.variantOptions.length === 0
        ? true
        : policy.variantOptions.some((v) => v.inStock)),
    stockCount: p.isAvailable === false
      ? 0
      : policy.variantOptions.length === 0
      ? 25
      : policy.variantOptions.length * 25,
    deliveryDays: '3–5 business days',
    tags: p.tags,
    sections,
    specifications: {
      material:
        p.compatibleMaterials.length > 1
          ? `${p.baseMaterial} (${p.compatibleMaterials.join(' / ')})`
          : p.baseMaterial,
      dimensions:
        dimensionsText ||
        (heightMm ? `${heightMm} mm Height` : null) ||
        (p.isFunctionalFit
          ? '1:1 Exact Functional Print Scale'
          : p.sourceProfileTitle || 'Standard Print Profile Scale'),
      weight: `${resolvedBaseWeightG} g`,
      layerResolution:
        nozzleMm && layerMm
          ? `${nozzleMm} mm nozzle • ${layerMm} mm layer`
          : nozzleMm
          ? `${nozzleMm} mm nozzle`
          : layerMm
          ? `${layerMm} mm layer height`
          : '0.4 mm nozzle • 0.2 mm layer',
      finish: 'Hand-checked Satin / Matte Finish',
      infill: printMin ? `Est. ${Math.round((printMin / 60) * 10) / 10} hrs print time` : undefined,
      origin: 'Printed on demand in Printora Studio',
    },
    reviews: reviews.map((r) => ({
      id: r.id,
      userName: r.user.fullName,
      rating: r.rating,
      date: r.createdAt.toISOString(),
      title: r.title,
      comment: r.comment,
      variant: r.variantLabel ?? `${resolvedBaseWeightG}g`,
      photoUrls: Array.isArray(r.photoUrls) ? r.photoUrls : [],
      verifiedPurchase: r.isVerifiedPurchase,
      helpfulCount: r.helpfulCount ?? 0,
    })),
    questions: compact
      ? undefined
      : questions.map((q) => ({
          id: q.id,
          askerName: q.askerName,
          question: q.question,
          answer: q.answer,
          answeredBy: q.answeredBy ?? 'Printora Studio',
          answeredAt: q.answeredAt?.toISOString() ?? null,
          helpfulCount: q.helpfulCount,
          createdAt: q.createdAt.toISOString(),
        })),
    attribution: p.makerworldRef
      ? {
          creatorName: p.makerworldRef.creatorName,
          creatorUrl: p.makerworldRef.creatorUrl ?? undefined,
          designTitle: p.makerworldRef.designTitle,
          makerworldUrl: p.makerworldRef.makerworldUrl,
          licenseType: p.makerworldRef.licenseType,
          canonicalLicenseName: p.makerworldRef.canonicalLicenseName ?? undefined,
          licenseDeedUrl: p.makerworldRef.licenseDeedUrl ?? undefined,
          attributionRequired:
            !['CC0', 'CC0 1.0', 'CC0 1.0 UNIVERSAL', 'PUBLIC DOMAIN'].includes(
              p.makerworldRef.licenseType.toUpperCase().replace(/_/g, '-').trim()
            ),
          isPhysicalPrint: true,
          modificationsMade: p.isModifiedPrint,
          modificationsNote: p.modificationsNote ?? undefined,
          needsSpecReview: p.needsSpecReview,
        }
      : undefined,
  };
}

const serializeCompactProduct = (p: ProductWithRelations) => serializeProduct(p, true);
const serializeFullProduct = (
  p: ProductWithRelations,
  reviews: SerializedReviewRow[] = [],
  questions: SerializedQuestionRow[] = [],
  extraDetailImageUrls: string[] = []
) => serializeProduct(p, false, reviews, questions, extraDetailImageUrls);

function makerworldOnlyRefClause(): Prisma.MakerWorldModelWhereInput {
  return {
    deletedAt: null,
    syncStatus: 'ACTIVE',
    OR: [
      { providerSource: { in: ['fetchlayer', 'apish'] } },
      { makerworldUrl: { contains: 'makerworld.com', mode: 'insensitive' } },
    ],
  };
}

function publishedWhereClause(): Prisma.ProductWhereInput {
  return {
    publishStatus: 'PUBLISHED',
    deletedAt: null,
    NOT: [
      { name: { contains: 'dummy 13', mode: 'insensitive' } },
      { name: { contains: 'dummy13', mode: 'insensitive' } },
      { name: { contains: 'bambu 13', mode: 'insensitive' } },
      { name: { contains: 'lucky 13', mode: 'insensitive' } },
      { name: { contains: 'mini 13', mode: 'insensitive' } },
      { name: { contains: 'blank man', mode: 'insensitive' } },
      { name: { contains: 'kit card', mode: 'insensitive' } },
      { name: { contains: 'kit-card', mode: 'insensitive' } },
      { tags: { hasSome: ['dummy 13', 'DUMMY 13', 'dummy13', 'lucky 13', 'mini 13'] } },
    ],
    OR: [
      { makerworldRefId: null },
      {
        images: {
          some: {
            deletedAt: null,
            cacheStatus: 'CACHED',
            cachedStorageKey: { not: null },
            rightsStatus: { in: ['VERIFIED', 'STUDIO_CREATED', 'OWNER_APPROVED'] },
          },
        },
        makerworldRef: makerworldOnlyRefClause(),
      },
    ],
  };
}

const CATEGORY_IMAGE_KEYWORDS: Record<string, string[]> = {
  figurines: ['figure', 'figurine', 'dragon', 'statue', 'hero', 'samurai', 'sculpture'],
  'anime-figures': ['anime', 'action figure', 'death note', 'black clover', 'naruto', 'one piece', 'goku', 'gojo', 'luffy', 'mecha', 'chibi'],
  'lamps-lighting': ['lamp', 'moon', 'lantern', 'light', 'voronoi', 'led', 'shade'],
  portraits: ['lithophane', 'portrait', 'frame', 'bust', 'relief'],
  miniatures: ['mini', 'miniature', 'knight', 'capybara', 'cat', 'tabletop', 'rpg'],
  'home-decor': ['vase', 'planter', 'bowl', 'decor', 'pot', 'clock', 'wall'],
  keychains: ['keychain', 'keyring', 'pendant', 'charm'],
  'desk-accessories': ['desk', 'organizer', 'drawer', 'stand', 'holder', 'cable', 'gridfinity'],
  toys: ['fidget', 'toy', 'spinner', 'clicker', 'cube', 'puzzle', 'spiral'],
  animals: ['wolf', 'lion', 'löwe', 'cat', 'horse', 'dragon', 'fox', 'animal', 'dog'],
  'couple-gifts': ['couple', 'valentine', 'heart', 'love', 'embrace'],
  'personalized-gifts': ['personalized', 'custom', 'name', 'monogram', 'portachiavi'],
  architectural: ['architectural', 'building', 'tower', 'brick', 'lego', 'toolbox', 'city'],
};

async function resolveBestCategoryThumbnails(
  prisma: PrismaClient,
  categories: Array<{ id: string; slug: string; imageUrl: string | null }>
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const baseWhere = publishedWhereClause();

  await Promise.all(
    categories.map(async (cat) => {
      const candidates = await prisma.product.findMany({
        where: {
          AND: [
            baseWhere,
            { categoryId: cat.id },
            {
              images: {
                some: {
                  deletedAt: null,
                  rightsStatus: { in: ['VERIFIED', 'STUDIO_CREATED', 'OWNER_APPROVED'] },
                },
              },
            },
          ],
        },
        orderBy: [
          { externalPrintsCount: 'desc' },
          { ratingAvg: 'desc' },
          { reviewCount: 'desc' },
          { createdAt: 'desc' },
        ],
        take: 10,
        select: {
          name: true,
          images: {
            where: {
              deletedAt: null,
              rightsStatus: { in: ['VERIFIED', 'STUDIO_CREATED', 'OWNER_APPROVED'] },
            },
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
            take: 1,
            select: {
              cdnUrl: true,
              sourceUrl: true,
              cacheStatus: true,
              rightsStatus: true,
            },
          },
        },
      });

      const keywords = CATEGORY_IMAGE_KEYWORDS[cat.slug] ?? [];
      const keywordMatch =
        keywords.length > 0
          ? candidates.find((p) => {
              const lower = p.name.toLowerCase();
              return keywords.some((kw) => lower.includes(kw)) && p.images.length > 0;
            })
          : undefined;

      const best = keywordMatch ?? candidates.find((p) => p.images.length > 0);
      const bestImg = best?.images[0];
      const bestUrl = bestImg ? resolvePublicImageUrl(bestImg, 480) : undefined;

      result.set(cat.id, bestUrl || resolveCategoryImage(cat.slug, cat.imageUrl));
    })
  );

  return result;
}

const ANIME_SERIES_EXPANSIONS: Record<string, string[]> = {
  anime: [
    'anime',
    'manga',
    'gojo',
    'toji',
    'sukuna',
    'jujutsu',
    'luffy',
    'zoro',
    'one piece',
    'goku',
    'vegeta',
    'dragon ball',
    'naruto',
    'itachi',
    'madara',
    'sasuke',
    'kakashi',
    'eren',
    'levi',
    'attack on titan',
    'kenpachi',
    'ichigo',
    'bleach',
    'tanjiro',
    'nezuko',
    'inosuke',
    'demon slayer',
    'denji',
    'chainsaw man',
    'baki',
    'sung jinwoo',
    'solo leveling',
  ],
  marvel: [
    'marvel',
    'iron man',
    'ironman',
    'spider man',
    'spiderman',
    'doctor doom',
    'dr doom',
    'victor von doom',
    'moon knight',
    'thor',
    'magneto',
    'silver surfer',
    'red hulk',
    'furia rossa',
    'furia verde',
    'hulk',
    'deadpool',
    'wolverine',
    'captain america',
    'venom',
    'thanos',
    'black panther',
    'loki',
    'avengers',
  ],
  'attack on titan': ['attack on titan', 'shingeki no kyojin', 'eren yeager', 'levi ackerman', 'mikasa ackerman', 'colossal titan'],
  'death note': ['death note', 'ryuk', 'light yagami', 'misa amane', 'l death note'],
  'black clover': ['black clover', 'asta', 'yami sukehiro', 'demon dweller', 'nero'],
  'naruto shippuden': ['naruto shippuden', 'naruto', 'sasuke uchiha', 'kakashi hatake', 'itachi uchiha', 'akatsuki'],
  'one piece': ['one piece', 'monkey d luffy', 'luffy', 'roronoa zoro', 'tony tony chopper'],
  'dragon ball': ['dragon ball', 'son goku', 'goku', 'vegeta', 'shenron'],
  'jujutsu kaisen': ['jujutsu kaisen', 'gojo satoru', 'sukuna', 'yuji itadori', 'megumi fushiguro'],
  'demon slayer': ['demon slayer', 'kimetsu no yaiba', 'tanjiro', 'nezuko', 'zenitsu', 'rengoku'],
  'chainsaw man': ['chainsaw man', 'denji', 'pochita', 'makima'],
  'solo leveling': ['solo leveling', 'sung jinwoo', 'igris', 'kasaka'],
  bleach: ['bleach', 'ichigo kurosaki', 'rukia kuchiki', 'kenpachi zaraki'],
  'my hero academia': ['my hero academia', 'izuku midoriya', 'bakugo', 'all might'],
  'hunter x hunter': ['hunter x hunter', 'gon freecss', 'killua zoldyck', 'hisoka'],
  'spy x family': ['spy x family', 'anya forger', 'yor forger'],
  pokemon: ['pokemon', 'pikachu', 'charizard', 'mewtwo', 'gengar'],
  gundam: ['gundam', 'gunpla', 'rx-78', 'barbatos'],
  evangelion: ['evangelion', 'eva-01', 'rei ayanami', 'asuka langley'],
};

const COMPOUND_QUERY_EQUIVALENTS: Record<string, string[]> = {
  spiderman: ['spiderman', 'spider man'],
  'spider man': ['spider man', 'spiderman'],
  ironman: ['ironman', 'iron man'],
  'iron man': ['iron man', 'ironman'],
  batman: ['batman', 'bat man'],
  superman: ['superman', 'super man'],
  deadpool: ['deadpool', 'dead pool'],
  onepiece: ['onepiece', 'one piece'],
  keychain: ['keychain', 'key chain'],
  'key chain': ['key chain', 'keychain'],
  dummy13: ['dummy13', 'dummy 13'],
  'dummy 13': ['dummy 13', 'dummy13'],
  hueforge: ['hueforge', 'hue forge'],
  darthvader: ['darthvader', 'darth vader'],
  actionfigure: ['actionfigure', 'action figure'],
};

function normalizeForExactSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesSearchTokenStrict(normalizedHaystack: string, rawToken: string): boolean {
  const token = normalizeForExactSearch(rawToken);
  if (!token || !normalizedHaystack) return false;
  const escaped = escapeRegExp(token);
  // Short words (<=4 chars like "cat", "art", "man", "toy") require full word/plural match
  // so "cat" does not match "certificate" and "art" does not match "print in parts".
  const pattern =
    token.length <= 4
      ? new RegExp(`(?:^|\\s)${escaped}(?:s|es)?(?:$|\\s)`)
      : new RegExp(`(?:^|\\s)${escaped}`);
  return pattern.test(normalizedHaystack);
}

function matchesPhraseStrict(normalizedHaystack: string, phrase: string): boolean {
  const tokens = normalizeForExactSearch(phrase)
    .split(' ')
    .filter((tok) => tok.length > 0);
  if (tokens.length === 0) return false;
  return tokens.every((tok) => matchesSearchTokenStrict(normalizedHaystack, tok));
}

function matchAnimeSeries(term: string): { series: string; aliases: string[] } | null {
  const lower = normalizeForExactSearch(term);
  // Only expand when user searches the exact series name (e.g. "dragon ball", "demon slayer"),
  // never when searching a specific character ("goku", "tanjiro") or adding qualifiers ("naruto lamp").
  const entry = ANIME_SERIES_EXPANSIONS[lower];
  return entry ? { series: lower, aliases: entry } : null;
}

function hasWordBoundaryMatch(textLower: string, phraseLower: string): boolean {
  if (!phraseLower) return false;
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(phraseLower)}([^a-z0-9]|$)`, 'i');
  return pattern.test(textLower);
}

const MECHANICAL_PRINT_KEYWORDS = [
  'blaster',
  'excavator',
  'tractor',
  'compliant mechanism',
  'washer',
  'strainer',
  'organizer',
  'bracket',
  'clamp',
  'hinge',
  'skadis',
];

const ONE_PIECE_ANIME_KEYWORDS = [
  'luffy',
  'zoro',
  'nami',
  'sanji',
  'chopper',
  'usopp',
  'robin',
  'franky',
  'brook',
  'jinbe',
  'shanks',
  'ace',
  'law',
  'straw hat',
  'pirate',
  'sunny',
  'merry',
  'devil fruit',
  'gomu',
  'anime',
  'manga',
  'figurine',
  'chibi',
];

interface SearchFilterContext {
  primaryTerm: string;
  phraseVariants: string[];
  terms: string[];
  matchedSeries: string | null;
  whereClause: Prisma.ProductWhereInput;
}

function buildPhraseVariants(term: string): string[] {
  const normalized = normalizeForExactSearch(term);
  const direct = COMPOUND_QUERY_EQUIVALENTS[normalized];
  if (direct) {
    return [...new Set([term, ...direct])];
  }
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length === 1) {
    const equiv = COMPOUND_QUERY_EQUIVALENTS[tokens[0]];
    if (equiv) return [...new Set([term, ...equiv])];
  } else if (tokens.length >= 2) {
    const joined = tokens.join('');
    const equiv = COMPOUND_QUERY_EQUIVALENTS[joined];
    if (equiv) return [...new Set([term, ...equiv])];
  }
  return [term];
}

function buildSearchFilter(rawTerm: string): SearchFilterContext {
  const term = rawTerm.trim();
  const lowerTerm = term.toLowerCase();
  const matchedAnime = matchAnimeSeries(term);
  const phraseVariants = buildPhraseVariants(term);
  const terms = matchedAnime
    ? [...new Set([...phraseVariants, ...matchedAnime.aliases])]
    : phraseVariants;

  const orClauses: Prisma.ProductWhereInput[] = [];
  for (const t of terms) {
    const lower = t.toLowerCase();
    const hyphenated = lower.replace(/\s+/g, '-');

    orClauses.push(
      { name: { contains: t, mode: 'insensitive' } },
      { tags: { has: lower } },
      { tags: { has: hyphenated } }
    );

    const variantTokens = normalizeForExactSearch(t)
      .split(' ')
      .filter((tok) => tok.length >= 2);
    if (variantTokens.length >= 2) {
      orClauses.push({
        AND: variantTokens.map((tok) => ({
          name: { contains: tok, mode: 'insensitive' },
        })),
      });
    }
  }

  const andParts: Prisma.ProductWhereInput[] = [{ OR: orClauses }];
  if (normalizeForExactSearch(lowerTerm) === 'one piece') {
    andParts.push(
      { NOT: { name: { contains: 'in one piece', mode: 'insensitive' } } },
      { NOT: { name: { contains: 'printed in one', mode: 'insensitive' } } },
      { NOT: { name: { contains: 'compliant mechanism', mode: 'insensitive' } } }
    );
  }

  return {
    primaryTerm: term,
    phraseVariants,
    terms,
    matchedSeries: matchedAnime?.series ?? null,
    whereClause: andParts.length === 1 ? andParts[0] : { AND: andParts },
  };
}

export function filterExactSearchProducts<
  T extends Pick<ProductWithRelations, 'name' | 'tags'>
>(candidates: T[], ctx: SearchFilterContext): T[] {
  const matchPhrases = ctx.matchedSeries ? ctx.terms : ctx.phraseVariants;
  const nameMatches = candidates.filter((p) => {
    const normalizedName = normalizeForExactSearch(p.name);
    return matchPhrases.some((phrase) => matchesPhraseStrict(normalizedName, phrase));
  });

  if (nameMatches.length > 0) {
    return nameMatches;
  }

  // Fallback only when zero product titles match: require strict word-boundary match in tags.
  return candidates.filter((p) => {
    const normalizedTags = normalizeForExactSearch((p.tags ?? []).join(' '));
    return matchPhrases.some((phrase) => matchesPhraseStrict(normalizedTags, phrase));
  });
}

const COLLECTOR_FIGURE_KEYWORDS = [
  'action figure',
  'figurine',
  'figure',
  'statue',
  'bust',
  'chibi',
  'mecha',
  'articulated',
  'jointed',
  'diorama',
  'gear 5',
  'gear five',
  'hinokami',
  'katana',
  'sword',
  'miniblade',
  'fullblade',
  'nichirin',
  'collector',
  'funko',
  'lamp',
  'marvel',
  'avengers',
  'iron man',
  'ironman',
  'spider-man',
  'spiderman',
  'thor',
  'doctor doom',
  'dr doom',
  'doctor octopus',
  'doc ock',
  'captain america',
  'black panther',
  'deadpool',
  'venom',
  'wolverine',
  'thanos',
  'moon knight',
  'realistic',
  'sculpt',
  'superhero',
  'mark 85',
  'mark lxxxv',
  'zoro',
  'luffy',
  'goku',
  'vegeta',
  'gojo',
  'baron harkonnen',
  'superman',
  'flash',
  'daredevil',
  'silver surfer',
  'ultron',
  'mysterio',
  'magneto',
  'omni man',
  'spawn',
  'tmnt',
  'darth vader',
  'stormtrooper',
  'mandalorian',
  'master chief',
  'cloud strife',
  'frieren',
  'kenshiro',
  'igris',
  'denji',
  'todoroki',
  'deku',
  'eren yeager',
  'kokushibo',
  'tommy shelby',
];

const PASTED_ACTION_FIGURE_HIGHLIGHTS = [
  'batman riding a motorcycle',
  'iron man mark 85',
  'emperor doom',
  'moon knight',
  'vegeta on the toilet',
  'black panther action',
  'black panther - stealth',
  'magneto',
  'god of thunder',
  'omni man',
  'navy seals action',
  'denji chainsaw man',
  'ken masters',
  'a1 mini mecha',
  'atlas',
  'lara craft',
  'lara croft',
  'kenshiro',
  'dr. doom on throne',
  'sad captain america',
  'silver surfer',
  'roronoa zoro',
  'batman bust',
  'tmnt action figure',
  'ultron',
  'mini darth vader',
  'cloud strife',
  'batou',
  'stranger things',
  'spawn action figure',
  'mysterio',
  'sad spiderman',
  'captain america - 150mm',
  'venom - symbiote',
  'frieren',
  'shadow knight igris',
  'shoto todoroki',
  'sanemi shinazugawa',
  'mitsuri kanroji',
  'giyu tomioka',
  'tengen uzui',
  'izuku midoriya',
  'eren yeager',
  'kokushibo',
  'dabi bust',
  'shinobu kocho',
  'gyomei himejima',
  'satoru gojo statue',
  'goku ultra instinct',
  'spiderman ps4 action',
  'kamehameha',
  'daredevil',
  'mandalorian',
  'superman figure',
  'hulk smash',
  'master chief',
  'deadpool figurine',
  'buzz lightyear',
  'super mario - action figure',
  'springbonnie',
  'optimus prime',
  'megatron',
];

export const PASTED_TRENDING_COLLECTION_HIGHLIGHTS = [
  'luffy gear 5',
  'fantasy figure action',
  'goblin - norman osborn',
  'norman osborn',
  'sandman - spiderman',
  'deadpool & wolverine explosive',
  'spiderman skull bust',
  'mysterio - 150mm',
  'venom bust',
  'doctor doom bust',
  'symbiote suit spider-man',
  'toji fushiguro',
  'ryomen sukuna',
  'spider-man - crouching pose',
  'skinning knife',
  'bone queen',
  'spiderman spell box',
  'detailed arc reactor',
  'pikachu’s spark',
  "pikachu's spark",
  'das ding (the thing)',
  'ben grimm',
  'yujiro sigma aura',
  'noir vigilante: the gargoyle perch',
  'otto octavius',
  'captain america bust',
  'yujiro hanma',
  'mew & mewtwo',
  'the genetic paradox',
  'woverine - fan art',
  'the susanoo awakening',
  'deadpool bust - ams multicolor',
  'voldemort dark lord',
  'two faces of genius',
  'frost axe one-handed',
  'naruto uzumaki – six paths',
  'cyclops x sentinel',
  'sleeping 1989 batmobile',
  'train stop subway diorama',
  'thor – avengers – figurine',
  'rayquaza ornamental statue',
  'luffy laughing',
  'omni-man: the viltrumite',
  'black panther action figurine',
  'moon knight - fan art',
  'venom charizard',
  'venomized blastoise',
  'doctor doom – fantastic 4',
  'war machine – avengers',
  'doctor doom sentinel throne',
  'hanging upside down street lamp',
  'thor with stormbreaker',
  'moon knight bust',
  'moon knight lamp',
  'iron man vs doctor doom',
  'marvel superhero head keychains',
  'master of magnetism',
  'doctor doom unveiled',
  'iron man mark 85',
  'the thing fan art bust',
  'davy jones pirate lord',
  'jason & lucia edge sitters',
  'amalgamation of screaming souls',
  'doctor octopus – spider-man – figurine',
];

function isHighlightedActionFigure(nameLower: string, tagsLower: string[]): boolean {
  if (tagsLower.includes('action-figure-featured')) {
    return true;
  }
  return (
    PASTED_ACTION_FIGURE_HIGHLIGHTS.some((kw) => nameLower.includes(kw)) ||
    PASTED_TRENDING_COLLECTION_HIGHLIGHTS.some((kw) => nameLower.includes(kw))
  );
}

const FLAT_ACCESSORY_KEYWORDS = [
  'earring',
  'bookmark',
  'coaster',
  'magnet',
  'keychain',
  'keyring',
  'pencil topper',
  'cookie cutter',
  'stencil',
  'silhouette',
  'wall art',
  'hueforge',
  'lithophane',
];

function resolveSourceTier(
  p: ProductWithRelations
): 'makerworld' | 'printables' | 'other' {
  const src = p.makerworldRef?.providerSource?.toLowerCase() ?? '';
  const url = p.makerworldRef?.makerworldUrl?.toLowerCase() ?? '';
  if (src === 'fetchlayer' || src === 'apish' || url.includes('makerworld.com')) {
    return 'makerworld';
  }
  if (src === 'printables' || url.includes('printables.com')) {
    return 'printables';
  }
  return 'other';
}

function scoreCollectorFigureQuality(
  p: ProductWithRelations,
  searchedTermLower?: string,
  categoryContextSlug?: string
): number {
  const nameLower = p.name.toLowerCase();
  const tagsLower = p.tags.map((t) => t.toLowerCase());
  const combined = `${nameLower} ${tagsLower.join(' ')}`;

  let score = 0;

  if (
    !searchedTermLower &&
    categoryContextSlug === 'anime-figures' &&
    isHighlightedActionFigure(nameLower, tagsLower)
  ) {
    score += 3000;
  }

  if (!searchedTermLower && PASTED_TRENDING_COLLECTION_HIGHLIGHTS.some((kw) => nameLower.includes(kw))) {
    score += 2500;
  }

  if (!searchedTermLower && tagsLower.includes('owner-collection')) {
    score += 2000;
  }

  // Source tier preference: MakerWorld on top, Printables in between, other sources after
  const sourceTier = resolveSourceTier(p);
  if (sourceTier === 'makerworld') {
    score += 260;
  } else if (sourceTier === 'printables') {
    score += 110;
  }

  if (
    nameLower.includes('in one piece') ||
    nameLower.includes('printed in one') ||
    nameLower.includes('compliant mechanism') ||
    nameLower.includes('excavator') ||
    nameLower.includes('tractor') ||
    nameLower.includes('submerged era')
  ) {
    score -= 600;
  }

  const applyFigurePreference =
    Boolean(searchedTermLower) ||
    p.category.slug === 'anime-figures' ||
    p.category.slug === 'figurines';

  if (applyFigurePreference) {
    const isCollectorFigure = COLLECTOR_FIGURE_KEYWORDS.some((kw) => combined.includes(kw));
    if (isCollectorFigure) {
      score += 320;
    }

    const explicitlySearchedAccessory = searchedTermLower
      ? FLAT_ACCESSORY_KEYWORDS.some((kw) => searchedTermLower.includes(kw))
      : false;

    if (!explicitlySearchedAccessory && !isCollectorFigure) {
      if (FLAT_ACCESSORY_KEYWORDS.some((kw) => combined.includes(kw))) {
        score -= 260;
      }
    }
    if (
      !searchedTermLower &&
      (nameLower.includes('kit card') || nameLower.includes('fidget') || nameLower.includes('dummy 13'))
    ) {
      score -= 140;
    }
  }

  if (p.images.length >= 4) {
    score += 130;
  } else if (p.images.length >= 2) {
    score += 75;
  }

  const popularityBonus = Math.min(
    90,
    Math.log10((p.externalPrintsCount ?? 0) + 1) * 16 + Math.min(25, p.reviewCount ?? 0)
  );

  return score + popularityBonus;
}

function scoreSearchResult(
  p: ProductWithRelations,
  ctx: SearchFilterContext
): number {
  const primaryLower = ctx.primaryTerm.toLowerCase();
  const primaryNorm = normalizeForExactSearch(ctx.primaryTerm);
  const primaryHyphenated = primaryLower.replace(/\s+/g, '-');
  const nameLower = p.name.toLowerCase();
  const nameNorm = normalizeForExactSearch(p.name);
  const tagsLower = p.tags.map((t) => t.toLowerCase());
  const categorySlug = p.category.slug;

  let score = 0;

  if (nameLower === primaryLower || nameNorm === primaryNorm) {
    score += 2000;
  } else if (nameNorm.startsWith(`${primaryNorm} `) || nameLower.startsWith(primaryLower)) {
    score += 650;
  } else if (
    hasWordBoundaryMatch(nameLower, primaryLower) ||
    hasWordBoundaryMatch(nameNorm, primaryNorm)
  ) {
    score += 500;
  } else if (
    ctx.phraseVariants.some(
      (v) =>
        hasWordBoundaryMatch(nameLower, v.toLowerCase()) ||
        hasWordBoundaryMatch(nameNorm, normalizeForExactSearch(v))
    )
  ) {
    score += 500;
  } else if (nameLower.includes(primaryLower) || nameNorm.includes(primaryNorm)) {
    score += 220;
  }

  const queryTokens = primaryNorm.split(' ').filter((tok) => tok.length >= 2);
  if (
    queryTokens.length >= 2 &&
    queryTokens.every((tok) => matchesSearchTokenStrict(nameNorm, tok))
  ) {
    score += 350;
  }

  for (const alias of ctx.terms) {
    const aliasLower = alias.toLowerCase();
    const aliasNorm = normalizeForExactSearch(alias);
    if (aliasLower === primaryLower || aliasNorm === primaryNorm) continue;
    if (hasWordBoundaryMatch(nameLower, aliasLower) || hasWordBoundaryMatch(nameNorm, aliasNorm)) {
      score += 360;
      break;
    }
    if (nameLower.includes(aliasLower) || nameNorm.includes(aliasNorm)) {
      score += 180;
      break;
    }
  }

  if (tagsLower.includes(primaryLower) || tagsLower.includes(primaryHyphenated)) {
    score += 220;
  } else if (
    ctx.terms.some((alias) => {
      const a = alias.toLowerCase();
      return tagsLower.includes(a) || tagsLower.includes(a.replace(/\s+/g, '-'));
    })
  ) {
    score += 140;
  }

  if (ctx.matchedSeries) {
    if (
      categorySlug === 'anime-figures' ||
      categorySlug === 'figurines' ||
      categorySlug === 'miniatures'
    ) {
      score += 250;
    }

    if (ctx.matchedSeries === 'one piece') {
      const hasAnimeSignal =
        categorySlug === 'anime-figures' ||
        ONE_PIECE_ANIME_KEYWORDS.some(
          (kw) => nameLower.includes(kw) || tagsLower.some((t) => t.includes(kw))
        );
      const hasMechanicalWord = MECHANICAL_PRINT_KEYWORDS.some((kw) => nameLower.includes(kw));
      if (!hasAnimeSignal && hasMechanicalWord) {
        score -= 500;
      }
    }
  }

  return score + scoreCollectorFigureQuality(p, primaryLower);
}

const liveSearchCooldown = new Map<string, number>();
const LIVE_SEARCH_COOLDOWN_MS = 10 * 60 * 1000;
let backgroundSearchSyncBusy = false;

async function syncMissingSearchResults(
  prisma: PrismaClient,
  env: AppEnv,
  term: string,
  options?: { quickRaceMs?: number }
): Promise<boolean> {
  const key = term.trim().toLowerCase();
  if (key.length < 2) return false;
  const fetchLayerKey = env.FETCHLAYER_API_KEY?.trim();
  if (!fetchLayerKey) return false;

  const lastAt = liveSearchCooldown.get(key) ?? 0;
  if (Date.now() - lastAt < LIVE_SEARCH_COOLDOWN_MS) {
    return false;
  }
  liveSearchCooldown.set(key, Date.now());

  const fetchLayerProvider = new FetchLayerMakerWorldProvider({
    apiKey: fetchLayerKey,
    baseUrl: env.FETCHLAYER_BASE_URL,
    timeoutMs: 8_000,
    maxRetries: 0,
  });

  const trimmed = term.trim();
  const raceMs = options?.quickRaceMs ?? 0;
  let importedAny = false;

  const runMakerWorldSearchSync = async () => {
    try {
      const summary = await runMakerWorldSync({
        prisma,
        provider: fetchLayerProvider,
        options: {
          query: trimmed,
          limit: 24,
          pages: 1,
          fetchDetails: false,
          cacheImages: true,
          autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
          allowOwnerApprovedMedia: true,
          autoPublishAllImported: true,
        },
      });
      if (summary.modelsCreated > 0 || summary.modelsUpdated > 0) {
        importedAny = true;
        invalidateAllCatalogCaches();
      }
      return summary;
    } catch {
      return null;
    }
  };

  if (raceMs > 0) {
    const syncJob = runMakerWorldSearchSync();
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), raceMs));
    await Promise.race([syncJob, timeout]);
    return importedAny;
  }

  if (!backgroundSearchSyncBusy) {
    backgroundSearchSyncBusy = true;
    void runMakerWorldSearchSync().finally(() => {
      backgroundSearchSyncBusy = false;
    });
  }
  return false;
}

export async function registerCatalogRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  options?: { mediaProvider?: IMakerWorldProvider; env?: AppEnv; redis?: Redis }
) {
  const isTestEnv = options?.env?.NODE_ENV === 'test';
  const catalogCache = new TtlLruCache(250);
  const mediaCache = new MediaByteCache();
  if (!isTestEnv) {
    catalogCache.attachRedis(options?.redis);
    registerCatalogCache(catalogCache);
  }

  const cachedCompute = async <T>(
    key: string,
    ttlMs: number,
    compute: () => Promise<T>,
    shouldCache?: (val: T) => boolean,
    redisTtlSeconds?: number
  ): Promise<T> => {
    if (isTestEnv) {
      return compute();
    }
    return catalogCache.getOrCompute(key, ttlMs, compute, shouldCache, redisTtlSeconds);
  };

  app.get('/api/v1/categories', async (_request, reply) => {
    reply.header('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
    return cachedCompute('categories:all', 300_000, async () => {
      const categories = await prisma.category.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { displayOrder: 'asc' },
        include: {
          _count: {
            select: {
              products: {
                where: publishedWhereClause(),
              },
            },
          },
        },
      });

      const bestThumbnails = await resolveBestCategoryThumbnails(prisma, categories);

      return {
        items: categories.map((c) => ({
          id: c.slug,
          slug: c.slug,
          name: c.name,
          description: c.description ?? '',
          image: bestThumbnails.get(c.id) ?? resolveCategoryImage(c.slug, c.imageUrl),
          itemCount: c._count.products,
          featured: true,
        })),
      };
    });
  });

  app.get('/api/v1/home', async (_request, reply) => {
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return cachedCompute('home:v10', 300_000, async () => {
      const categories = await prisma.category.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { displayOrder: 'asc' },
        include: {
          _count: {
            select: {
              products: { where: publishedWhereClause() },
            },
          },
        },
      });

      const baseWhere = publishedWhereClause();

      const findHeroSlideProduct = (extraWhere: Prisma.ProductWhereInput) =>
        typeof prisma.product?.findFirst === 'function'
          ? prisma.product
              .findFirst({
                where: { AND: [baseWhere, extraWhere] },
                orderBy: [{ externalPrintsCount: 'desc' }, { createdAt: 'desc' }],
                include: PRODUCT_SERIALIZE_INCLUDE,
              })
              .catch(() => null)
          : Promise.resolve(null);

      const [
        bestThumbnails,
        trending,
        bestsellers,
        newArrivals,
        personalized,
        under500,
        totalExplore,
        ownerCollectionExplore,
        exploreGeneral,
        heroOmniMan,
        heroRetroLamp,
        heroWaveGyro,
        heroHeadphoneStand,
        heroKerambit,
      ] = await Promise.all([
        resolveBestCategoryThumbnails(prisma, categories),
        prisma.product.findMany({
          where: { AND: [baseWhere, { isFeaturedTrending: true }] },
          orderBy: [
            { externalPrintsCount: 'desc' },
            { reviewCount: 'desc' },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
          take: 8,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.product.findMany({
          where: { AND: [baseWhere, { isBestseller: true }] },
          orderBy: [
            { externalPrintsCount: 'desc' },
            { reviewCount: 'desc' },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
          take: 8,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.product.findMany({
          where: { AND: [baseWhere, { isNewArrival: true }] },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          take: 8,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.product.findMany({
          where: { AND: [baseWhere, { isCustomizable: true }] },
          orderBy: [
            { ratingAvg: 'desc' },
            { externalPrintsCount: 'desc' },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
          take: 8,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.product.findMany({
          where: { AND: [baseWhere, { sellingPricePaise: { lte: 50000 } }] },
          orderBy: [{ sellingPricePaise: 'asc' }, { externalPrintsCount: 'desc' }, { id: 'asc' }],
          take: 8,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.product.count({ where: baseWhere }),
        prisma.product.findMany({
          where: { AND: [baseWhere, { tags: { has: 'owner-collection' } }] },
          orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
          take: 100,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.product.findMany({
          where: baseWhere,
          orderBy: [{ externalPrintsCount: 'desc' }, { reviewCount: 'desc' }, { id: 'asc' }],
          take: 36,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        findHeroSlideProduct({
          OR: [
            { name: { contains: 'omni-man', mode: 'insensitive' } },
            { name: { contains: 'omni man', mode: 'insensitive' } },
          ],
        }),
        findHeroSlideProduct({ name: { contains: 'Korbstruktur', mode: 'insensitive' } }),
        findHeroSlideProduct({ name: { contains: 'Gyro Fidget Spinner', mode: 'insensitive' } }),
        findHeroSlideProduct({
          AND: [
            { name: { contains: 'Headphone Stand', mode: 'insensitive' } },
            { name: { contains: 'Swing', mode: 'insensitive' } },
          ],
        }),
        findHeroSlideProduct({
          OR: [
            { name: { contains: 'Kerambit', mode: 'insensitive' } },
            { name: { contains: 'Karambit', mode: 'insensitive' } },
          ],
        }),
      ]);

      const ownerSeen = new Set(ownerCollectionExplore.map((p) => p.id));
      const sortedRest = [...exploreGeneral]
        .filter((p) => !ownerSeen.has(p.id))
        .sort((a, b) => scoreCollectorFigureQuality(b) - scoreCollectorFigureQuality(a));
      const isPastedTrending = (p: ProductWithRelations) => {
        const lower = p.name.toLowerCase();
        return PASTED_TRENDING_COLLECTION_HIGHLIGHTS.some((kw) => lower.includes(kw));
      };
      const firstPageExploreLimit = Math.min(100, Math.max(24, ownerCollectionExplore.length));
      const pastedInOwner = ownerCollectionExplore.filter(isPastedTrending);
      const otherOwner = ownerCollectionExplore.filter((p) => !isPastedTrending(p));
      const pastedTrendingMatches = sortedRest.filter(isPastedTrending);
      const restWithoutPasted = sortedRest.filter((p) => !isPastedTrending(p));
      const exploreTop = [
        ...pastedInOwner,
        ...pastedTrendingMatches,
        ...otherOwner,
        ...restWithoutPasted,
      ].slice(0, firstPageExploreLimit);
      const trendingLimit = Math.min(36, Math.max(24, ownerCollectionExplore.length));
      const trendingCandidates = [
        ...pastedInOwner,
        ...pastedTrendingMatches,
        ...otherOwner,
        ...trending,
      ];
      const trendingSeen = new Set<string>();
      const trendingTop = trendingCandidates
        .filter((p) => {
          if (trendingSeen.has(p.id)) return false;
          trendingSeen.add(p.id);
          return true;
        })
        .slice(0, trendingLimit);

      const heroSlideCandidates = [
        heroOmniMan,
        heroRetroLamp,
        heroWaveGyro,
        heroHeadphoneStand,
        heroKerambit,
      ].filter((p): p is ProductWithRelations => Boolean(p));

      return {
        categories: categories.map((c) => ({
          id: c.slug,
          slug: c.slug,
          name: c.name,
          description: c.description ?? '',
          image: bestThumbnails.get(c.id) ?? resolveCategoryImage(c.slug, c.imageUrl),
          itemCount: c._count.products,
          featured: true,
        })),
        heroSlides: heroSlideCandidates.map(serializeCompactProduct),
        sections: {
          trending: trendingTop.map(serializeCompactProduct),
          bestsellers: bestsellers.map(serializeCompactProduct),
          newArrivals: newArrivals.map(serializeCompactProduct),
          personalized: personalized.map(serializeCompactProduct),
          under500: under500.map(serializeCompactProduct),
        },
        explore: {
          items: exploreTop.map(serializeCompactProduct),
          total: totalExplore,
          page: 1,
          totalPages: Math.max(1, Math.ceil(totalExplore / 24)),
          hasMore: exploreTop.length < totalExplore,
        },
      };
    });
  });

  app.get('/api/v1/products', async (request, reply) => {
    const query = queryProductsSchema.parse(request.query);
    reply.header('Cache-Control', 'public, max-age=45, stale-while-revalidate=180');

    const cacheKey = `products:v5:${JSON.stringify(query)}`;
    return cachedCompute(
      cacheKey,
      120_000,
      async () => {
    const andFilters: Prisma.ProductWhereInput[] = [publishedWhereClause()];

    let searchContext: SearchFilterContext | null = null;
    if (query.q && query.q.trim()) {
      searchContext = buildSearchFilter(query.q);
      andFilters.push(searchContext.whereClause);
    }

    if (query.category && query.category !== 'all') {
      andFilters.push({
        category: { slug: query.category },
      });
      if (query.category === 'anime-figures') {
        andFilters.push(
          { NOT: { name: { contains: 'in one piece', mode: 'insensitive' } } },
          { NOT: { name: { contains: 'printed in one', mode: 'insensitive' } } },
          { NOT: { name: { contains: 'compliant mechanism', mode: 'insensitive' } } },
          { NOT: { name: { contains: 'Submerged Era', mode: 'insensitive' } } }
        );
      }
    }

    if (query.section) {
      switch (query.section) {
        case 'trending':
          andFilters.push({ isFeaturedTrending: true });
          break;
        case 'bestsellers':
          andFilters.push({ isBestseller: true });
          break;
        case 'new-arrivals':
          andFilters.push({ isNewArrival: true });
          break;
        case 'personalized':
          andFilters.push({ isCustomizable: true });
          break;
        case 'under-500':
          andFilters.push({ sellingPricePaise: { lte: 50000 } });
          break;
        case 'offers':
          andFilters.push({ discountPercent: { gte: 20 } });
          break;
      }
    }

    if (typeof query.minPrice === 'number') {
      andFilters.push({ sellingPricePaise: { gte: Math.round(query.minPrice * 100) } });
    }
    if (typeof query.maxPrice === 'number') {
      andFilters.push({ sellingPricePaise: { lte: Math.round(query.maxPrice * 100) } });
    }
    if (typeof query.minRating === 'number' && query.minRating > 0) {
      andFilters.push({ ratingAvg: { gte: query.minRating } });
    }
    if (query.materials) {
      const mats = query.materials
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      if (mats.length > 0) {
        andFilters.push({ baseMaterial: { in: mats } });
      }
    }
    if (query.colors) {
      const cols = query.colors
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cols.length > 0) {
        andFilters.push({
          variants: { some: { colorName: { in: cols } } },
        });
      }
    }
    if (query.sizes) {
      const szs = query.sizes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (szs.length > 0) {
        andFilters.push({
          variants: { some: { sizeLabel: { in: szs } } },
        });
      }
    }
    if (query.customizableOnly === 'true') {
      andFilters.push({ isCustomizable: true });
    }
    if (query.inStockOnly === 'true') {
      andFilters.push({
        isAvailable: true,
        OR: [{ variants: { none: {} } }, { variants: { some: { inStock: true } } }],
      });
    }

    const where: Prisma.ProductWhereInput = { AND: andFilters };

    let orderBy: Prisma.ProductOrderByWithRelationInput[];
    switch (query.sort) {
      case 'price-asc':
        orderBy = [{ sellingPricePaise: 'asc' }];
        break;
      case 'price-desc':
        orderBy = [{ sellingPricePaise: 'desc' }];
        break;
      case 'rating':
        orderBy = [{ ratingAvg: 'desc' }, { reviewCount: 'desc' }];
        break;
      case 'newest':
        orderBy = [{ isNewArrival: 'desc' }, { createdAt: 'desc' }];
        break;
      case 'discount':
        orderBy = [{ discountPercent: 'desc' }];
        break;
      case 'popular':
      default:
        orderBy = [
          { externalPrintsCount: 'desc' },
          { reviewCount: 'desc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ];
        break;
    }

    const usePrioritizedPopular = query.sort === 'popular';
    const skip = (query.page - 1) * query.limit;

    const loadProductsPage = async () => {
      if (searchContext) {
        const searchCandidateLimit = 400;
        const [rawCount, candidates] = await Promise.all([
          prisma.product.count({ where }),
          prisma.product.findMany({
            where,
            orderBy,
            take: searchCandidateLimit,
            include: PRODUCT_SERIALIZE_INCLUDE,
          }),
        ]);

        const exactMatches = filterExactSearchProducts(candidates, searchContext);
        const orderedMatches = usePrioritizedPopular
          ? [...exactMatches].sort(
              (a, b) => scoreSearchResult(b, searchContext!) - scoreSearchResult(a, searchContext!)
            )
          : exactMatches;
        const exactTotal =
          candidates.length < searchCandidateLimit
            ? orderedMatches.length
            : Math.max(orderedMatches.length, rawCount);

        return [exactTotal, orderedMatches.slice(skip, skip + query.limit)] as const;
      }

      if (usePrioritizedPopular && skip + query.limit <= 480) {
        // Fixed pool size guarantees zero ranking shifts or overlaps across pages 1..12
        const poolTake = 480;
        const makerworldTake = 100;
        const makerworldWhere: Prisma.ProductWhereInput = {
          AND: [
            where,
            {
              makerworldRef: {
                OR: [
                  { providerSource: { in: ['fetchlayer', 'apish'] } },
                  { makerworldUrl: { contains: 'makerworld.com', mode: 'insensitive' } },
                ],
              },
            },
          ],
        };

        const [count, makerworldPool, generalPool, ownerCollectionPool, actionFigureFeaturedPool] =
          await Promise.all([
            prisma.product.count({ where }),
            prisma.product.findMany({
              where: makerworldWhere,
              orderBy,
              take: makerworldTake,
              include: PRODUCT_SERIALIZE_INCLUDE,
            }),
            prisma.product.findMany({
              where,
              orderBy,
              take: poolTake,
              include: PRODUCT_SERIALIZE_INCLUDE,
            }),
            prisma.product.findMany({
              where: { AND: [where, { tags: { has: 'owner-collection' } }] },
              orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
              take: 200,
              include: PRODUCT_SERIALIZE_INCLUDE,
            }),
            query.category === 'anime-figures'
              ? prisma.product.findMany({
                  where: { AND: [where, { tags: { has: 'action-figure-featured' } }] },
                  orderBy: [{ updatedAt: 'desc' }, { externalPrintsCount: 'desc' }, { id: 'asc' }],
                  take: 200,
                  include: PRODUCT_SERIALIZE_INCLUDE,
                })
              : Promise.resolve([] as ProductWithRelations[]),
          ]);

        const deduped = new Map<string, ProductWithRelations>();
        for (const item of [
          ...(actionFigureFeaturedPool ?? []),
          ...(ownerCollectionPool ?? []),
          ...makerworldPool,
          ...generalPool,
        ]) {
          deduped.set(item.id, item);
        }

        const ranked = [...deduped.values()].sort(
          (a, b) =>
            scoreCollectorFigureQuality(b, undefined, query.category) -
            scoreCollectorFigureQuality(a, undefined, query.category)
        );
        return [count, ranked.slice(skip, skip + query.limit)] as const;
      }

      return Promise.all([
        prisma.product.count({ where }),
        prisma.product.findMany({
          where,
          orderBy,
          skip,
          take: query.limit,
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
      ]);
    };

    let [total, records] = await loadProductsPage();

    // On-demand live sync:
    // - If local matches already exist (total >= 1 && total < 15), return immediately
    //   and enrich in the background without blocking the user.
    // - Only if total === 0, do a fast <=3.5s sync race for immediate first results.
    if (
      query.q &&
      query.q.trim().length >= 2 &&
      query.page === 1 &&
      total < 15 &&
      options?.env &&
      options.env.NODE_ENV !== 'test'
    ) {
      if (total === 0) {
        const synced = await syncMissingSearchResults(prisma, options.env, query.q.trim(), {
          quickRaceMs: 2_000,
        });
        if (synced) {
          [total, records] = await loadProductsPage();
        }
      } else {
        void syncMissingSearchResults(prisma, options.env, query.q.trim());
      }
    }

    const totalPages = Math.max(1, Math.ceil(total / query.limit));

    return {
      items: records.map(serializeCompactProduct),
      total,
      page: query.page,
      totalPages,
      hasMore: query.page * query.limit < total,
    };
    },
    (res) => res.total > 0
    );
  });

  app.get('/api/v1/products/suggestions', async (request, reply) => {
    const { q } = z.object({ q: z.string().optional().default('') }).parse(request.query);
    const term = q.trim();
    if (!term) {
      return { products: [], categories: [] };
    }

    reply.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=90');
    return cachedCompute(`suggestions:${term.toLowerCase()}`, 45_000, async () => {
      const searchContext = buildSearchFilter(term);

      const [candidateProducts, categories] = await Promise.all([
        prisma.product.findMany({
          where: {
            AND: [publishedWhereClause(), searchContext.whereClause],
          },
          take: 60,
          orderBy: [{ externalPrintsCount: 'desc' }, { reviewCount: 'desc' }],
          include: PRODUCT_SERIALIZE_INCLUDE,
        }),
        prisma.category.findMany({
          where: {
            isActive: true,
            name: { contains: term, mode: 'insensitive' },
          },
          take: 4,
        }),
      ]);

      const products = filterExactSearchProducts(candidateProducts, searchContext)
        .sort((a, b) => scoreSearchResult(b, searchContext) - scoreSearchResult(a, searchContext))
        .slice(0, 6);

      return {
        products: products.map(serializeCompactProduct),
        categories: categories.map((c) => ({
          id: c.slug,
          slug: c.slug,
          name: c.name,
          description: c.description ?? '',
          image: resolveCategoryImage(c.slug, c.imageUrl),
          itemCount: 0,
        })),
      };
    });
  });

  app.get('/api/v1/products/:slugOrId', async (request, reply) => {
    const { slugOrId } = z.object({ slugOrId: z.string().min(1) }).parse(request.params);
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=180');

    return cachedCompute(`product:v5:${slugOrId}`, 60_000, async () => {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          slugOrId
        );

      const product = await prisma.product.findFirst({
        where: {
          AND: [
            publishedWhereClause(),
            isUuid ? { OR: [{ slug: slugOrId }, { id: slugOrId }] } : { slug: slugOrId },
          ],
        },
        include: PRODUCT_SERIALIZE_INCLUDE,
      });

      if (!product) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      const simProfile = extractSimilarityProfile({
        name: product.name,
        tags: product.tags,
        categorySlug: product.category.slug,
      });
      const simKeywordWhere = buildSimilarityKeywordWhere(simProfile);

      const [similarPool, reviews, questions] = await Promise.all([
        prisma.product
          .findMany({
            where: {
              AND: [
                publishedWhereClause(),
                { id: { not: product.id } },
                simKeywordWhere
                  ? { OR: [simKeywordWhere, { categoryId: product.categoryId }] }
                  : { categoryId: product.categoryId },
              ],
            },
            orderBy: [{ externalPrintsCount: 'desc' }, { reviewCount: 'desc' }],
            take: 36,
            include: PRODUCT_SERIALIZE_INCLUDE,
          })
          .catch(() => [] as ProductWithRelations[]),
        isFirestoreEnabledForEnv(options?.env)
          ? listFirestoreProductReviews(product.id, 50)
              .then((fsRows): SerializedReviewRow[] =>
                fsRows.map((r) => ({
                  id: r.id,
                  rating: r.rating,
                  title: r.title,
                  comment: r.comment,
                  variantLabel: r.variantLabel,
                  photoUrls: r.photoUrls ?? [],
                  helpfulCount: r.helpfulCount ?? 0,
                  isVerifiedPurchase: r.isVerifiedPurchase,
                  createdAt: new Date(r.createdAt),
                  user: { fullName: r.userName },
                }))
              )
              .catch(() => [] as SerializedReviewRow[])
          : prisma.productReview
              .findMany({
                where: { productId: product.id, deletedAt: null },
                orderBy: [{ helpfulCount: 'desc' }, { createdAt: 'desc' }],
                take: 50,
                include: {
                  user: { select: { fullName: true } },
                },
              })
              .catch(() => [] as SerializedReviewRow[]),
        prisma.productQuestion
          .findMany({
            where: { productId: product.id, isPublished: true },
            orderBy: [{ helpfulCount: 'desc' }, { createdAt: 'desc' }],
            take: 30,
          })
          .catch(() => []),
      ]);

      let candidatePool = similarPool;
      if (candidatePool.length < 12) {
        const extraPopular = await prisma.product
          .findMany({
            where: {
              AND: [publishedWhereClause(), { id: { not: product.id } }],
            },
            orderBy: [{ isFeaturedTrending: 'desc' }, { externalPrintsCount: 'desc' }],
            take: 16,
            include: PRODUCT_SERIALIZE_INCLUDE,
          })
          .catch(() => [] as ProductWithRelations[]);
        candidatePool = [...candidatePool, ...extraPopular];
      }

      const rankedSimilar = rankSimilarCandidates(product, candidatePool);
      const related = rankedSimilar.slice(0, 8);
      const relatedIds = new Set(related.map((p) => p.id));
      const sameCategoryRest = candidatePool.filter(
        (p) => !relatedIds.has(p.id) && p.categoryId === product.categoryId
      );
      const alsoBoughtPool = [
        ...sameCategoryRest,
        ...rankedSimilar.filter((p) => !relatedIds.has(p.id)),
      ];
      const alsoBoughtSeen = new Set<string>();
      const alsoBought = alsoBoughtPool
        .filter((p) => {
          if (alsoBoughtSeen.has(p.id)) return false;
          alsoBoughtSeen.add(p.id);
          return true;
        })
        .slice(0, 8);

      let extraDetailImages: string[] = [];
      if (
        product.makerworldRefId &&
        product.images.length <= 1 &&
        typeof prisma.makerWorldModel?.findUnique === 'function'
      ) {
        const mwRow = await prisma.makerWorldModel
          .findUnique({
            where: { id: product.makerworldRefId },
            select: { rawPayload: true },
          })
          .catch(() => null);
        if (mwRow?.rawPayload) {
          extraDetailImages = extractGalleryUrlsFromRawPayload(
            mwRow.rawPayload,
            product.images.map((i) => i.sourceUrl),
            8
          );
        }
      }

      return {
        product: serializeFullProduct(product, reviews, questions, extraDetailImages),
        related: related.map(serializeCompactProduct),
        alsoBought: alsoBought.map(serializeCompactProduct),
      };
    });
  });

  app.post('/api/v1/products/:slugOrId/reviews', async (request, reply) => {
    await enforceRateLimit(request, reply, options?.redis, {
      namespace: 'product_reviews',
      max: 12,
      windowMs: 10 * 60 * 1000,
    });
    const jwtSecret = options?.env?.AUTH_SECRET || options?.env?.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET;
    if (!jwtSecret) {
      throw new AppError('Authentication configuration unavailable', 500, 'AUTH_CONFIG_ERROR');
    }
    const auth = await requireActiveSession(request, prisma, jwtSecret);
    const { slugOrId } = z.object({ slugOrId: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        rating: z.coerce.number().int().min(1).max(5),
        title: z.string().trim().min(2).max(160),
        comment: z.string().trim().min(4).max(1500),
        variantLabel: z.string().trim().max(120).optional(),
        photoUrls: z.array(z.string().max(450_000)).max(3).optional(),
      })
      .parse(request.body);

    const sanitizedPhotos = (body.photoUrls ?? []).filter(
      (u) =>
        isSafeExternalHttpUrl(u) ||
        /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(u)
    );

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);
    const product = await prisma.product.findFirst({
      where: {
        AND: [
          publishedWhereClause(),
          isUuid ? { OR: [{ slug: slugOrId }, { id: slugOrId }] } : { slug: slugOrId },
        ],
      },
      select: { id: true, slug: true },
    });
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const verifiedOrderCount = await prisma.orderItem.count({
      where: {
        productId: product.id,
        order: {
          userId: auth.userId,
          deletedAt: null,
          status: { not: 'CANCELLED' },
        },
      },
    });

    if (isFirestoreEnabledForEnv(options?.env)) {
      const reviewer = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { fullName: true },
      });
      const fsResult = await upsertFirestoreProductReview({
        productId: product.id,
        userId: auth.userId,
        userName: reviewer?.fullName ?? 'Printora Customer',
        rating: body.rating,
        title: body.title,
        comment: body.comment,
        variantLabel: body.variantLabel || null,
        photoUrls: sanitizedPhotos,
        isVerifiedPurchase: verifiedOrderCount > 0,
      });

      await prisma.product.update({
        where: { id: product.id },
        data: { ratingAvg: fsResult.ratingAvg, reviewCount: fsResult.reviewCount },
      });

      invalidateAllCatalogCaches();

      return reply.status(201).send({
        review: {
          id: fsResult.review.id,
          userName: fsResult.review.userName,
          rating: fsResult.review.rating,
          date: fsResult.review.createdAt,
          title: fsResult.review.title,
          comment: fsResult.review.comment,
          variant: fsResult.review.variantLabel ?? 'Standard',
          photoUrls: fsResult.review.photoUrls ?? [],
          verifiedPurchase: fsResult.review.isVerifiedPurchase,
          helpfulCount: fsResult.review.helpfulCount ?? 0,
        },
        rating: fsResult.ratingAvg,
        reviewCount: fsResult.reviewCount,
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const savedReview = await tx.productReview.upsert({
        where: {
          productId_userId: {
            productId: product.id,
            userId: auth.userId,
          },
        },
        create: {
          productId: product.id,
          userId: auth.userId,
          rating: body.rating,
          title: body.title,
          comment: body.comment,
          variantLabel: body.variantLabel || null,
          photoUrls: sanitizedPhotos,
          isVerifiedPurchase: verifiedOrderCount > 0,
        },
        update: {
          rating: body.rating,
          title: body.title,
          comment: body.comment,
          variantLabel: body.variantLabel || null,
          ...(body.photoUrls !== undefined ? { photoUrls: sanitizedPhotos } : {}),
          isVerifiedPurchase: verifiedOrderCount > 0,
          deletedAt: null,
        },
        include: {
          user: { select: { fullName: true } },
        },
      });

      const stats = await tx.productReview.aggregate({
        where: { productId: product.id, deletedAt: null },
        _avg: { rating: true },
        _count: { _all: true },
      });

      const reviewCount = stats._count._all;
      const ratingAvg =
        reviewCount > 0 && stats._avg.rating !== null
          ? Number(Number(stats._avg.rating).toFixed(2))
          : 0;

      await tx.product.update({
        where: { id: product.id },
        data: { ratingAvg, reviewCount },
      });

      return { savedReview, ratingAvg, reviewCount };
    });

    invalidateAllCatalogCaches();

    return reply.status(201).send({
      review: {
        id: result.savedReview.id,
        userName: result.savedReview.user.fullName,
        rating: result.savedReview.rating,
        date: result.savedReview.createdAt.toISOString(),
        title: result.savedReview.title,
        comment: result.savedReview.comment,
        variant: result.savedReview.variantLabel ?? 'Standard',
        photoUrls: result.savedReview.photoUrls,
        verifiedPurchase: result.savedReview.isVerifiedPurchase,
        helpfulCount: result.savedReview.helpfulCount,
      },
      rating: result.ratingAvg,
      reviewCount: result.reviewCount,
    });
  });

  app.post('/api/v1/reviews/:reviewId/helpful', async (request) => {
    const { reviewId } = z.object({ reviewId: z.string().min(1) }).parse(request.params);
    if (isFirestoreEnabledForEnv(options?.env)) {
      const fsUpdated = await incrementFirestoreProductReviewHelpful(reviewId);
      if (!fsUpdated) {
        throw new AppError('Review not found', 404, 'REVIEW_NOT_FOUND');
      }
      invalidateAllCatalogCaches();
      return fsUpdated;
    }

    const updated = await prisma.productReview.update({
      where: { id: reviewId },
      data: { helpfulCount: { increment: 1 } },
      select: { id: true, helpfulCount: true },
    });
    invalidateAllCatalogCaches();
    return updated;
  });

  app.post('/api/v1/products/:slugOrId/questions', async (request, reply) => {
    await enforceRateLimit(request, reply, options?.redis, {
      namespace: 'product_questions',
      max: 12,
      windowMs: 10 * 60 * 1000,
    });
    const jwtSecret = options?.env?.AUTH_SECRET || options?.env?.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET || '';
    const auth = jwtSecret ? getOptionalAuthUser(request, jwtSecret) : null;
    const { slugOrId } = z.object({ slugOrId: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        question: z.string().trim().min(5).max(600),
        askerName: z.string().trim().min(2).max(120).optional(),
      })
      .parse(request.body);

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);
    const product = await prisma.product.findFirst({
      where: {
        AND: [
          publishedWhereClause(),
          isUuid ? { OR: [{ slug: slugOrId }, { id: slugOrId }] } : { slug: slugOrId },
        ],
      },
      select: { id: true, name: true, slug: true },
    });
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    let askerName = body.askerName?.trim() || 'Printora Shopper';
    if (auth?.userId) {
      const user = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { fullName: true },
      });
      if (user?.fullName) askerName = user.fullName;
    }

    const created = await prisma.productQuestion.create({
      data: {
        productId: product.id,
        userId: auth?.userId ?? null,
        askerName,
        question: body.question,
      },
    });

    if (options?.env) {
      void notifyStudioAdmins({
        prisma,
        title: `New Product Question on ${product.name}`,
        body: `${askerName} asked: "${body.question}"`,
        type: 'PRODUCT_QA',
        linkUrl: '/',
        gateway: buildNotificationGatewayFromEnv(options.env),
      }).catch(() => {});
    }

    invalidateAllCatalogCaches();
    return reply.status(201).send({
      question: {
        id: created.id,
        askerName: created.askerName,
        question: created.question,
        answer: created.answer,
        answeredBy: created.answeredBy,
        answeredAt: null,
        helpfulCount: created.helpfulCount,
        createdAt: created.createdAt.toISOString(),
      },
    });
  });

  app.post('/api/v1/questions/:questionId/helpful', async (request) => {
    const { questionId } = z.object({ questionId: z.string().uuid() }).parse(request.params);
    const updated = await prisma.productQuestion.update({
      where: { id: questionId },
      data: { helpfulCount: { increment: 1 } },
      select: { id: true, helpfulCount: true },
    });
    invalidateAllCatalogCaches();
    return updated;
  });

  app.get('/api/v1/pincode/:pinCode', async (request) => {
    const { pinCode } = z.object({ pinCode: z.string().min(4).max(12) }).parse(request.params);
    return estimateDeliveryForPinCode(pinCode);
  });

  app.post('/api/v1/products/:slugOrId/stock-alert', async (request, reply) => {
    await enforceRateLimit(request, reply, options?.redis, {
      namespace: 'stock_alert',
      max: 15,
      windowMs: 10 * 60 * 1000,
    });
    const jwtSecret = options?.env?.AUTH_SECRET || options?.env?.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET || '';
    const auth = jwtSecret ? getOptionalAuthUser(request, jwtSecret) : null;
    const { slugOrId } = z.object({ slugOrId: z.string().min(1) }).parse(request.params);
    const body = z
      .object({
        email: z.string().trim().email().max(255).optional(),
        phone: z.string().trim().min(6).max(32).optional(),
      })
      .refine((d) => Boolean(d.email || d.phone || auth?.userId), {
        message: 'Provide an email or phone number to receive back-in-stock alerts.',
      })
      .parse(request.body ?? {});

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);
    const product = await prisma.product.findFirst({
      where: {
        AND: [
          publishedWhereClause(),
          isUuid ? { OR: [{ slug: slugOrId }, { id: slugOrId }] } : { slug: slugOrId },
        ],
      },
      select: { id: true, name: true },
    });
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    let email = body.email ?? null;
    let phone = body.phone ?? null;
    if (auth?.userId && (!email || !phone)) {
      const user = await prisma.user.findUnique({
        where: { id: auth.userId },
        select: { email: true, phone: true },
      });
      email = email ?? user?.email ?? null;
      phone = phone ?? user?.phone ?? null;
    }

    const sub = await prisma.stockAlertSubscription.create({
      data: {
        productId: product.id,
        userId: auth?.userId ?? null,
        email,
        phone,
      },
    });

    return reply.status(201).send({
      subscribed: true,
      id: sub.id,
      productName: product.name,
    });
  });

  app.get('/sitemap.xml', async (_request, reply) => {
    const baseUrl = 'https://printoraofficial.vercel.app';
    const products = await prisma.product.findMany({
      where: publishedWhereClause(),
      orderBy: { updatedAt: 'desc' },
      take: 500,
      select: { slug: true, updatedAt: true },
    });
    const staticPaths = ['', '/shop', '/custom-printing', '/info/about', '/info/faqs', '/info/returns'];
    const urls = [
      ...staticPaths.map(
        (p) => `<url><loc>${baseUrl}${p}</loc><changefreq>daily</changefreq></url>`
      ),
      ...products.map(
        (p) =>
          `<url><loc>${baseUrl}/product/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod><changefreq>weekly</changefreq></url>`
      ),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
    return reply.header('Content-Type', 'application/xml; charset=utf-8').send(xml);
  });

  app.get('/api/v1/media/:imageId', async (request, reply) => {
    const { imageId } = z.object({ imageId: z.string().uuid() }).parse(request.params);

    const cachedMedia = isTestEnv ? undefined : mediaCache.get(imageId);
    if (cachedMedia) {
      if (request.headers['if-none-match'] === cachedMedia.etag) {
        return reply.code(304).send();
      }
      return reply
        .header('Content-Type', cachedMedia.mime)
        .header('ETag', cachedMedia.etag)
        .header('Cross-Origin-Resource-Policy', 'cross-origin')
        .header('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400, immutable')
        .send(cachedMedia.bytes);
    }

    const img = await prisma.productImage.findUnique({ where: { id: imageId } });
    if (!img) {
      throw new AppError('Image not found', 404, 'IMAGE_NOT_FOUND');
    }

    if (
      img.rightsStatus !== 'VERIFIED' &&
      img.rightsStatus !== 'STUDIO_CREATED' &&
      img.rightsStatus !== 'OWNER_APPROVED'
    ) {
      throw new AppError(
        'Image media rights have not been verified for public display',
        403,
        'IMAGE_RIGHTS_UNVERIFIED'
      );
    }

    const sendWithCache = (bytes: Buffer, mime: string) => {
      const etag = `"pz-${imageId}-${bytes.byteLength}"`;
      if (!isTestEnv) {
        mediaCache.set(imageId, { bytes, mime, etag });
      }
      if (request.headers['if-none-match'] === etag) {
        return reply.code(304).send();
      }
      return reply
        .header('Content-Type', mime)
        .header('ETag', etag)
        .header('Cross-Origin-Resource-Policy', 'cross-origin')
        .header('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400, immutable')
        .send(bytes);
    };

    if (img.cacheStatus === 'CACHED' && img.cachedStorageKey) {
      const filePath = path.join(getImageStorageDir(), img.cachedStorageKey);
      try {
        const bytes = await fs.readFile(filePath);
        return sendWithCache(bytes, mimeFromStorageKey(img.cachedStorageKey));
      } catch (err) {
        if (!img.sourceUrl || !isSafeExternalHttpUrl(img.sourceUrl)) {
          request.log.warn({ err, imageId, filePath }, 'Cached image file missing or unreadable');
          throw new AppError('Cached image file is unavailable', 404, 'IMAGE_FILE_MISSING');
        }
      }
    }

    if (img.sourceUrl && isSafeExternalHttpUrl(img.sourceUrl)) {
      if (!isTestEnv && isMakerWorldCdnUrl(img.sourceUrl)) {
        return reply
          .header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
          .redirect(optimizeMakerWorldImageUrl(img.sourceUrl, 640));
      }
      try {
        const recovered = await recoverMissingProductImage({
          prisma,
          imageId: img.id,
          sourceUrl: img.sourceUrl,
          provider: options?.mediaProvider,
        });
        return sendWithCache(recovered.bytes, recovered.mime);
      } catch (recoverErr) {
        request.log.warn(
          { err: recoverErr, imageId, sourceUrl: img.sourceUrl },
          'Failed to recover image on demand from sourceUrl'
        );
        throw new AppError('Cached image file is unavailable', 404, 'IMAGE_FILE_MISSING');
      }
    }

    throw new AppError('Image has not been cached yet', 404, 'IMAGE_NOT_CACHED');
  });
}
