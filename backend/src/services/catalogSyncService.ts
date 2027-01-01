import type { PrismaClient, PricingRule, ProductPublishStatus } from '@prisma/client';
import type {
  IMakerWorldProvider,
  MakerWorldSearchParams,
} from '../integrations/makerworld/types.js';
import { resolveStoreCategory } from './categoryMapper.js';
import { buildProductDescription } from './descriptionGenerator.js';
import { cacheProductImages } from './imageCacheService.js';
import { type AutoImagePolicy, verifyCommercialLicense } from './licenseVerifier.js';
import { calculateProductPricing } from './pricingEngine.js';
import {
  computeDiscountPercent,
  DEFAULT_SIZE_TIER,
  HELMET_FLAT_PRICE_PAISE,
  HELMET_MRP_PAISE,
  LAMP_FLAT_PRICE_PAISE,
  LAMP_MRP_PAISE,
  resolvePricingPolicyKind,
} from './sizePricingPolicy.js';
import { sanitizeMakerWorldModelForPipeline, selectPipelineImageUrls } from './pipelineGuard.js';
import {
  detectFunctionalFitModel,
  resolveMaterialsFromProfiles,
  selectPrimaryAndVariantProfiles,
} from './profileSelector.js';
import {
  isOffloadedStub,
  offloadMakerWorldRawPayloadToFirestore,
} from './storageOverflowService.js';
import { isFirestoreConfigured } from '../db/firestore.js';
import { syncProductVariants } from './variantSyncService.js';

export interface SyncRunOptions {
  query: string;
  categoryIds?: string[];
  licenses?: string[];
  sortBy?: MakerWorldSearchParams['sortBy'];
  limit?: number;
  pages?: number;
  cursor?: string;
  fetchDetails?: boolean;
  cacheImages?: boolean;
  autoImagePolicy?: AutoImagePolicy;
  allowOwnerApprovedMedia?: boolean;
  autoPublishAllImported?: boolean;
  overflowToFirestore?: boolean;
  markCollectionFeatured?: boolean;
  markActionFigureFeatured?: boolean;
  forceCategorySlug?: string;
  onlyNew?: boolean;
}

export interface SyncRunSummary {
  syncLogId: string;
  modelsFetched: number;
  modelsCommerciallyVerified: number;
  modelsRejectedLicense: number;
  modelsHeldCommercialReview: number;
  modelsHeldImageRights: number;
  imagesVerifiedAndCached: number;
  modelsCreated: number;
  modelsUpdated: number;
  modelsPublished: number;
  modelsHeldForReview: number;
  modelsSkippedLicense: number;
  modelsSkippedExisting?: number;
  creditsOrRequestsUsed: number;
  nextCursor?: string;
  providerNotes: string[];
}

export interface CollectionSyncOptions {
  collection: string;
  limit?: number;
  pages?: number;
  cursor?: string;
  fetchDetails?: boolean;
  cacheImages?: boolean;
  autoImagePolicy?: AutoImagePolicy;
  allowOwnerApprovedMedia?: boolean;
  autoPublishAllImported?: boolean;
  overflowToFirestore?: boolean;
  markCollectionFeatured?: boolean;
  markActionFigureFeatured?: boolean;
  forceCategorySlug?: string;
  onlyNew?: boolean;
}

export interface CollectionSyncSummary extends SyncRunSummary {
  collectionTitle?: string;
}

function slugify(title: string, modelId: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'makerworld-design'}-${modelId}`;
}

function pickPricingRule(
  categoryId: string,
  rules: PricingRule[]
): PricingRule {
  const categoryRule = rules.find((r) => r.categoryId === categoryId && r.isActive);
  if (categoryRule) return categoryRule;

  const globalRule = rules.find((r) => r.isDefaultGlobal && r.isActive);
  if (globalRule) return globalRule;

  throw new Error('No active global PricingRule found. Run npm run db:seed first.');
}

export async function runMakerWorldSync(params: {
  prisma: PrismaClient;
  provider: IMakerWorldProvider;
  options: SyncRunOptions;
}): Promise<SyncRunSummary> {
  const { prisma, provider, options } = params;
  return runPagedImportSync({
    prisma,
    provider,
    syncType: 'KEYWORD_IMPORT',
    queryParams: options as unknown as object,
    options,
    fetchPage: (cursor) =>
      provider.searchModels({
        query: options.query,
        categoryIds: options.categoryIds,
        sortBy: options.sortBy ?? 'relevance',
        licenses: options.licenses,
        printableOnly: true,
        limit: options.limit ?? 10,
        cursor,
      }),
  });
}

export async function syncMakerWorldCollection(params: {
  prisma: PrismaClient;
  provider: IMakerWorldProvider;
  options: CollectionSyncOptions;
}): Promise<CollectionSyncSummary> {
  const { prisma, provider, options } = params;
  if (!provider.getCollectionModels) {
    throw new Error(`Provider "${provider.providerName}" does not support collection imports.`);
  }

  let resolvedTitle: string | undefined;
  const summary = await runPagedImportSync({
    prisma,
    provider,
    syncType: 'COLLECTION_IMPORT',
    queryParams: options as unknown as object,
    options: {
      ...options,
      markCollectionFeatured: true,
    },
    fetchPage: async (cursor) => {
      const page = await provider.getCollectionModels!({
        collection: options.collection,
        limit: options.limit ?? 15,
        cursor,
      });
      if (!resolvedTitle && page.collectionTitle) {
        resolvedTitle = page.collectionTitle;
      }
      return page;
    },
  });

  return {
    ...summary,
    ...(resolvedTitle ? { collectionTitle: resolvedTitle } : {}),
  };
}

async function runPagedImportSync(params: {
  prisma: PrismaClient;
  provider: IMakerWorldProvider;
  syncType: string;
  queryParams: object;
  options: Pick<
    SyncRunOptions,
    | 'pages'
    | 'cursor'
    | 'fetchDetails'
    | 'cacheImages'
    | 'autoImagePolicy'
    | 'allowOwnerApprovedMedia'
    | 'autoPublishAllImported'
    | 'overflowToFirestore'
    | 'markCollectionFeatured'
    | 'markActionFigureFeatured'
    | 'forceCategorySlug'
    | 'onlyNew'
  >;
  fetchPage: (
    cursor: string | undefined
  ) => ReturnType<IMakerWorldProvider['searchModels']>;
}): Promise<SyncRunSummary> {
  const { prisma, provider, syncType, queryParams, options, fetchPage } = params;
  const fetchDetails = options.fetchDetails ?? true;
  const cacheImages = options.cacheImages ?? true;
  const autoImagePolicy = options.autoImagePolicy ?? 'renders_only';
  const autoPublishAllImported = options.autoPublishAllImported ?? false;
  const markCollectionFeatured = options.markCollectionFeatured ?? false;
  const markActionFigureFeatured = options.markActionFigureFeatured ?? false;
  const forceCategorySlug = options.forceCategorySlug?.trim() || undefined;
  const onlyNew = Boolean(options.onlyNew);
  const allowOwnerApprovedMedia = Boolean(
    options.allowOwnerApprovedMedia || autoPublishAllImported
  );
  const maxPages = Math.max(1, options.pages ?? 1);

  const syncLog = await prisma.catalogSyncLog.create({
    data: {
      provider: provider.providerName,
      syncType,
      queryParams,
      status: 'RUNNING',
    },
  });

  let modelsFetched = 0;
  let modelsCommerciallyVerified = 0;
  let modelsRejectedLicense = 0;
  let modelsHeldCommercialReview = 0;
  let modelsHeldImageRights = 0;
  let imagesVerifiedAndCached = 0;
  let modelsCreated = 0;
  let modelsUpdated = 0;
  let modelsPublished = 0;
  let modelsHeldForReview = 0;
  let modelsSkippedLicense = 0;
  let modelsSkippedExisting = 0;
  let creditsOrRequestsUsed = 0;
  let cursor = options.cursor;
  const allNotes: string[] = [];

  try {
    const storeCategories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
    });
    const pricingRules = await prisma.pricingRule.findMany({
      where: { isActive: true },
    });

    if (storeCategories.length === 0) {
      throw new Error('No categories found in database. Run npm run db:seed first.');
    }

    for (let pageIdx = 0; pageIdx < maxPages; pageIdx++) {
      const searchRes = await fetchPage(cursor);

      creditsOrRequestsUsed += searchRes.creditsOrRequestsUsed;
      allNotes.push(...searchRes.providerNotes);
      cursor = searchRes.nextCursor;

      const processItem = async (summaryItem: (typeof searchRes.items)[number]) => {
        modelsFetched++;

        try {
          let enriched = summaryItem;
          if (fetchDetails) {
            try {
              const detailRes = await provider.getModelById(summaryItem.makerworldModelId);
              creditsOrRequestsUsed += detailRes.creditsOrRequestsUsed;
              if (detailRes.model) {
                enriched = {
                  ...summaryItem,
                  ...detailRes.model,
                  imageUrls:
                    detailRes.model.imageUrls.length > 0
                      ? detailRes.model.imageUrls
                      : summaryItem.imageUrls,
                  imageCandidates:
                    detailRes.model.imageCandidates && detailRes.model.imageCandidates.length > 0
                      ? detailRes.model.imageCandidates
                      : summaryItem.imageCandidates,
                  categories:
                    detailRes.model.categories.length > 0
                      ? detailRes.model.categories
                      : summaryItem.categories,
                  tags:
                    detailRes.model.tags.length > 0
                      ? detailRes.model.tags
                      : summaryItem.tags,
                };
              }
            } catch (detailErr) {
              allNotes.push(
                `${summaryItem.makerworldModelId}: detail fetch skipped (${detailErr instanceof Error ? detailErr.message : 'unavailable'})`
              );
            }
          }

          const guard = sanitizeMakerWorldModelForPipeline(enriched);
          if (!guard.ok) {
            allNotes.push(guard.reason);
            modelsHeldForReview++;
            return;
          }
          if (guard.guardNotes.length > 0) {
            allNotes.push(...guard.guardNotes.map((n) => `${guard.model.makerworldModelId}: ${n}`));
          }
          enriched = guard.model;

          const licenseCheck = verifyCommercialLicense(enriched, {
            autoImagePolicy,
            allowOwnerApprovedMedia,
          });
          if (licenseCheck.status === 'VERIFIED') {
            modelsCommerciallyVerified++;
          } else if (licenseCheck.status === 'PROHIBITED') {
            modelsRejectedLicense++;
          } else {
            modelsHeldCommercialReview++;
          }

          const titleLowerForForce = enriched.title.toLowerCase();
          const skipForcedActionCategory =
            forceCategorySlug === 'anime-figures' &&
            /\b(lamp|lantern|lightbox|keychain|keyring|coaster|bookmark|cookie cutter|in one piece|printed in one|compliant mechanism)\b/i.test(
              titleLowerForForce
            );
          const forcedCategory =
            forceCategorySlug && !skipForcedActionCategory
              ? storeCategories.find((c) => c.slug === forceCategorySlug)
              : undefined;
          const targetCategory =
            forcedCategory ??
            resolveStoreCategory(
              enriched.categories,
              enriched.tags,
              enriched.title,
              storeCategories
            );

          const profileSelection = selectPrimaryAndVariantProfiles(
            enriched.printProfiles,
            targetCategory.slug
          );
          const primaryProfile = profileSelection.primaryProfile;
          const materialInfo = resolveMaterialsFromProfiles(
            primaryProfile,
            profileSelection.validCustomerProfiles,
            targetCategory.slug
          );
          const isFunctionalFit = detectFunctionalFitModel(enriched, targetCategory.slug);

          const existingMw = await prisma.makerWorldModel.findUnique({
            where: { makerworldModelId: enriched.makerworldModelId },
            include: {
              product: {
                include: {
                  images: {
                    where: {
                      rightsStatus: { in: ['VERIFIED', 'OWNER_APPROVED', 'STUDIO_CREATED'] },
                      cacheStatus: 'CACHED',
                    },
                  },
                },
              },
            },
          });

          const isRemovedByOwner =
            existingMw?.product?.publishStatus === 'ARCHIVED' ||
            existingMw?.syncStatus === 'REMOVED_UPSTREAM';

          const resolvedFilamentG =
            primaryProfile?.estimatedFilamentGrams ?? enriched.estimatedFilamentGrams;
          const resolvedNozzleMm =
            primaryProfile?.nozzleDiameterMm ?? enriched.nozzleDiameterMm;
          const resolvedLayerMm =
            primaryProfile?.layerHeightMm ?? enriched.layerHeightMm;
          const resolvedHeightMm =
            primaryProfile?.heightMm ?? enriched.heightMm;
          const resolvedDimensionsText =
            primaryProfile?.dimensionsText ?? enriched.dimensionsText;

          const resolvedSyncStatus = isRemovedByOwner
            ? 'REMOVED_UPSTREAM'
            : licenseCheck.status === 'PROHIBITED' && !autoPublishAllImported
            ? 'BLOCKED_LICENSE'
            : 'ACTIVE';

          let storedRawPayload: unknown = enriched.rawPayload;
          if (
            (options.overflowToFirestore || isOffloadedStub(existingMw?.rawPayload)) &&
            isFirestoreConfigured()
          ) {
            try {
              storedRawPayload = await offloadMakerWorldRawPayloadToFirestore({
                makerworldModelId: enriched.makerworldModelId,
                providerSource: enriched.providerSource ?? provider.providerName,
                makerworldUrl: enriched.makerworldUrl,
                rawPayload: enriched.rawPayload,
              });
            } catch {
              // Keep inline payload if Firestore fails so zero data is lost
            }
          }

        const mwRecord = await prisma.makerWorldModel.upsert({
          where: { makerworldModelId: enriched.makerworldModelId },
          create: {
            makerworldModelId: enriched.makerworldModelId,
            providerSource: enriched.providerSource,
            makerworldUrl: enriched.makerworldUrl,
            designTitle: enriched.title,
            creatorName: enriched.creatorName,
            creatorUrl: enriched.creatorUrl,
            licenseType: enriched.licenseType,
            canonicalLicenseName: licenseCheck.canonicalLicenseName,
            licenseDeedUrl: licenseCheck.licenseDeedUrl,
            licenseNote: enriched.licenseNote,
            allowsRemixing: enriched.allowsRemixing,
            originalsCount: enriched.originalsCount ?? 0,
            hasContest: Boolean(enriched.hasContest),
            licenseAllowsCommercial: licenseCheck.allowsCommercial,
            commercialVerificationStatus: licenseCheck.status,
            imageRightsStatus: licenseCheck.imageRightsStatus,
            descriptionRightsStatus: licenseCheck.descriptionRightsStatus,
            commercialEvidence: licenseCheck.evidence as unknown as object,
            mediaRightsNote: licenseCheck.mediaRightsNote,
            isExclusiveProgram: enriched.isExclusiveProgram,
            selectedProfileId: primaryProfile?.profileId,
            estimatedFilamentG: resolvedFilamentG,
            estimatedPrintTimeMin: primaryProfile?.estimatedPrintTimeMinutes,
            nozzleDiameterMm: resolvedNozzleMm,
            layerHeightMm: resolvedLayerMm,
            heightMm: resolvedHeightMm,
            dimensionsText: resolvedDimensionsText?.slice(0, 160),
            needsAms: primaryProfile?.needsAms ?? false,
            downloadsCount: enriched.downloadsCount,
            likesCount: enriched.likesCount,
            ratingAvg: enriched.ratingAvg,
            rawPayload: storedRawPayload as object,
            syncStatus: resolvedSyncStatus,
            lastSyncedAt: new Date(),
          },
          update: {
            makerworldUrl: enriched.makerworldUrl,
            designTitle: enriched.title,
            creatorName: enriched.creatorName,
            creatorUrl: enriched.creatorUrl,
            licenseType: enriched.licenseType,
            canonicalLicenseName: licenseCheck.canonicalLicenseName,
            licenseDeedUrl: licenseCheck.licenseDeedUrl,
            licenseNote: enriched.licenseNote,
            allowsRemixing: enriched.allowsRemixing,
            originalsCount: enriched.originalsCount ?? 0,
            hasContest: Boolean(enriched.hasContest),
            licenseAllowsCommercial: licenseCheck.allowsCommercial,
            commercialVerificationStatus: licenseCheck.status,
            imageRightsStatus: licenseCheck.imageRightsStatus,
            descriptionRightsStatus: licenseCheck.descriptionRightsStatus,
            commercialEvidence: licenseCheck.evidence as unknown as object,
            mediaRightsNote: licenseCheck.mediaRightsNote,
            isExclusiveProgram: enriched.isExclusiveProgram,
            selectedProfileId: primaryProfile?.profileId,
            estimatedFilamentG: resolvedFilamentG,
            estimatedPrintTimeMin: primaryProfile?.estimatedPrintTimeMinutes,
            nozzleDiameterMm: resolvedNozzleMm,
            layerHeightMm: resolvedLayerMm,
            heightMm: resolvedHeightMm,
            dimensionsText: resolvedDimensionsText?.slice(0, 160),
            needsAms: primaryProfile?.needsAms ?? false,
            downloadsCount: enriched.downloadsCount,
            likesCount: enriched.likesCount,
            ratingAvg: enriched.ratingAvg,
            rawPayload: storedRawPayload as object,
            syncStatus: resolvedSyncStatus,
            lastSyncedAt: new Date(),
          },
        });

        const rule = pickPricingRule(targetCategory.id, pricingRules);
        const pricing = calculateProductPricing({
          filamentGrams: resolvedFilamentG,
          printTimeMinutes: primaryProfile?.estimatedPrintTimeMinutes,
          rule,
          priceOverridePaise: existingMw?.product?.priceOverridePaise,
          materialCostMultiplier: materialInfo.materialCostMultiplier,
        });
        if (!existingMw?.product?.priceOverridePaise && existingMw?.product?.isAutoPriced !== false) {
          const policyKind = resolvePricingPolicyKind(targetCategory.slug, enriched.title);
          if (policyKind === 'lamp') {
            pricing.finalSellingPaise = LAMP_FLAT_PRICE_PAISE;
            pricing.mrpPaise = LAMP_MRP_PAISE;
            pricing.discountPercent = computeDiscountPercent(LAMP_MRP_PAISE, LAMP_FLAT_PRICE_PAISE);
          } else if (policyKind === 'helmet') {
            pricing.finalSellingPaise = HELMET_FLAT_PRICE_PAISE;
            pricing.mrpPaise = HELMET_MRP_PAISE;
            pricing.discountPercent = computeDiscountPercent(HELMET_MRP_PAISE, HELMET_FLAT_PRICE_PAISE);
          } else if (policyKind === 'size_tiers') {
            pricing.finalSellingPaise = DEFAULT_SIZE_TIER.pricePaise;
            pricing.mrpPaise = DEFAULT_SIZE_TIER.mrpPaise;
            pricing.discountPercent = computeDiscountPercent(
              DEFAULT_SIZE_TIER.mrpPaise,
              DEFAULT_SIZE_TIER.pricePaise
            );
          }
        }
        const needsSpecReview =
          pricing.needsSpecReview || Boolean(profileSelection.suspiciousSpecNote);

        const existingReadyImages = existingMw?.product?.images ?? [];
        const hasStudioImage = existingReadyImages.some(
          (img) => img.rightsStatus === 'STUDIO_CREATED'
        );
        const policyCandidateUrls = selectPipelineImageUrls({
          model: enriched,
          autoImagePolicy,
          selectedRenderUrls: licenseCheck.imagePolicy.selectedRenderUrls,
          autoPublishAllImported,
        });
        const effectiveImageRightsStatus = hasStudioImage
          ? 'STUDIO_CREATED'
          : autoPublishAllImported &&
            policyCandidateUrls.length > 0 &&
            licenseCheck.imageRightsStatus === 'PENDING_REVIEW'
          ? 'OWNER_APPROVED'
          : licenseCheck.imageRightsStatus;

        const initialPublishStatus: ProductPublishStatus =
          isRemovedByOwner ||
          (licenseCheck.status === 'PROHIBITED' && !autoPublishAllImported)
            ? 'ARCHIVED'
            : 'PENDING_REVIEW';

        const productSlug = slugify(enriched.title, enriched.makerworldModelId);
        const baseMaterial = materialInfo.baseMaterial;
        const plateCount = primaryProfile?.plateCount ?? 1;
        const filamentColorCount = Math.max(
          1,
          primaryProfile?.filamentColors.length ?? 1
        );

        const descResult = buildProductDescription({
          model: enriched,
          categoryName: targetCategory.name,
          baseMaterial,
          primaryProfile,
          descriptionRightsVerified: licenseCheck.descriptionRightsStatus === 'VERIFIED',
          attributionRequired: licenseCheck.attributionRequired,
        });

        const isCollectionFeatured =
          markCollectionFeatured || Boolean(existingMw?.product?.tags?.includes('owner-collection'));
        const isActionFigureFeatured =
          markActionFigureFeatured ||
          Boolean(existingMw?.product?.tags?.includes('action-figure-featured'));
        const pinnedTags: string[] = [];
        if (isCollectionFeatured) pinnedTags.push('owner-collection');
        if (isActionFigureFeatured) pinnedTags.push('action-figure-featured');
        const productTags = [
          ...pinnedTags,
          ...enriched.tags.filter(
            (t) => t !== 'owner-collection' && t !== 'action-figure-featured'
          ),
        ].slice(0, 15);

        const product = await prisma.product.upsert({
          where: { makerworldRefId: mwRecord.id },
          create: {
            slug: productSlug,
            makerworldRefId: mwRecord.id,
            categoryId: targetCategory.id,
            name: enriched.title.slice(0, 300),
            shortDescription: descResult.shortDescription.slice(0, 500),
            description: descResult.description,
            baseMaterial,
            compatibleMaterials: materialInfo.compatibleMaterials,
            isFunctionalFit,
            sourceProfileTitle: primaryProfile?.title?.slice(0, 300) ?? null,
            plateCount,
            filamentColorCount,
            isCustomizable: false,
            mrpPaise: pricing.mrpPaise,
            sellingPricePaise: pricing.finalSellingPaise,
            discountPercent: pricing.discountPercent,
            isAutoPriced: true,
            needsSpecReview,
            specsSource: pricing.specsSource,
            imageRightsStatus: effectiveImageRightsStatus,
            descriptionSource: descResult.descriptionSource,
            publishStatus: initialPublishStatus,
            isFeaturedTrending: isCollectionFeatured || enriched.downloadsCount >= 500,
            isBestseller: enriched.printsCount >= 100 || enriched.downloadsCount >= 1000,
            isNewArrival: true,
            ratingAvg: 0,
            reviewCount: 0,
            externalPrintsCount: enriched.printsCount,
            printFileName: enriched.printFileName ?? null,
            printFileUrl: enriched.printFileUrl ?? null,
            tags: productTags,
          },
          update: {
            categoryId: targetCategory.id,
            name: enriched.title.slice(0, 300),
            shortDescription: descResult.shortDescription.slice(0, 500),
            description: descResult.description,
            baseMaterial,
            compatibleMaterials: materialInfo.compatibleMaterials,
            isFunctionalFit,
            sourceProfileTitle: primaryProfile?.title?.slice(0, 300) ?? null,
            plateCount,
            filamentColorCount,
            ...(existingMw?.product?.isAutoPriced === false ||
            existingMw?.product?.priceOverridePaise !== null
              ? {}
              : {
                  mrpPaise: pricing.mrpPaise,
                  sellingPricePaise: pricing.finalSellingPaise,
                  discountPercent: pricing.discountPercent,
                }),
            needsSpecReview,
            specsSource: pricing.specsSource,
            imageRightsStatus: effectiveImageRightsStatus,
            descriptionSource: descResult.descriptionSource,
            publishStatus: initialPublishStatus,
            isFeaturedTrending: isCollectionFeatured || enriched.downloadsCount >= 500,
            isBestseller: enriched.printsCount >= 100 || enriched.downloadsCount >= 1000,
            ...(isCollectionFeatured ? { isNewArrival: true } : {}),
            externalPrintsCount: enriched.printsCount,
            ...(enriched.printFileName ? { printFileName: enriched.printFileName } : {}),
            ...(enriched.printFileUrl ? { printFileUrl: enriched.printFileUrl } : {}),
            tags: productTags,
          },
        });

        if (existingMw?.product) {
          modelsUpdated++;
        } else {
          modelsCreated++;
        }

        await prisma.productPriceBreakdown.upsert({
          where: { productId: product.id },
          create: {
            productId: product.id,
            pricingRuleId: rule.id,
            materialCostPaise: pricing.materialCostPaise,
            machineElectricityPaise: pricing.machineElectricityPaise,
            laborCostPaise: pricing.laborCostPaise,
            packagingCostPaise: pricing.packagingCostPaise,
            calculatedCostPaise: pricing.calculatedCostPaise,
            calculatedSellingPaise: pricing.calculatedSellingPaise,
            usedFallbackSpecs: pricing.usedFallbackSpecs,
            calculatedAt: new Date(),
          },
          update: {
            pricingRuleId: rule.id,
            materialCostPaise: pricing.materialCostPaise,
            machineElectricityPaise: pricing.machineElectricityPaise,
            laborCostPaise: pricing.laborCostPaise,
            packagingCostPaise: pricing.packagingCostPaise,
            calculatedCostPaise: pricing.calculatedCostPaise,
            calculatedSellingPaise: pricing.calculatedSellingPaise,
            usedFallbackSpecs: pricing.usedFallbackSpecs,
            calculatedAt: new Date(),
          },
        });

        if (product.isAutoPriced && product.priceOverridePaise === null) {
          await syncProductVariants({
            prisma,
            productId: product.id,
            makerworldModelId: enriched.makerworldModelId,
            categorySlug: targetCategory.slug,
            productName: enriched.title,
            baseMaterial,
            baseWeightGrams: pricing.effectiveFilamentGrams,
            baseSellingPaise: pricing.finalSellingPaise,
            rule,
            validCustomerProfiles: profileSelection.validCustomerProfiles,
            isFunctionalFit,
          });
        }

        if (cacheImages && policyCandidateUrls.length > 0) {
          const cacheRights =
            effectiveImageRightsStatus === 'STUDIO_CREATED'
              ? 'OWNER_APPROVED'
              : effectiveImageRightsStatus;
          const imgSummary = await cacheProductImages({
            prisma,
            productId: product.id,
            imageUrls: policyCandidateUrls,
            provider,
            rightsStatus: cacheRights,
            sourceType: 'MAKERWORLD',
            rightsNote: licenseCheck.imagePolicy.imageRightsReason,
          });
          imagesVerifiedAndCached += imgSummary.cachedCount;
        }

        const readyCachedImageCount = await prisma.productImage.count({
          where: {
            productId: product.id,
            rightsStatus: { in: ['VERIFIED', 'OWNER_APPROVED', 'STUDIO_CREATED'] },
            cacheStatus: 'CACHED',
            cachedStorageKey: { not: null },
          },
        });
        const hasVerifiedImagesForPublish =
          (effectiveImageRightsStatus === 'VERIFIED' ||
            effectiveImageRightsStatus === 'OWNER_APPROVED' ||
            effectiveImageRightsStatus === 'STUDIO_CREATED') &&
          readyCachedImageCount > 0;

        let finalPublishStatus: ProductPublishStatus = initialPublishStatus;
        if (isRemovedByOwner) {
          finalPublishStatus = 'ARCHIVED';
        } else if (licenseCheck.status === 'PROHIBITED' && !autoPublishAllImported) {
          modelsSkippedLicense++;
          finalPublishStatus = 'ARCHIVED';
        } else if (
          readyCachedImageCount > 0 &&
          (autoPublishAllImported ||
            (licenseCheck.shouldAutoPublishCommercial && hasVerifiedImagesForPublish))
        ) {
          finalPublishStatus = 'PUBLISHED';
        } else {
          finalPublishStatus = 'PENDING_REVIEW';
          modelsHeldForReview++;
          if (licenseCheck.shouldAutoPublishCommercial && !hasVerifiedImagesForPublish) {
            modelsHeldImageRights++;
          }
        }

        if (finalPublishStatus !== product.publishStatus) {
          await prisma.product.update({
            where: { id: product.id },
            data: { publishStatus: finalPublishStatus },
          });
        }

        if (finalPublishStatus === 'PUBLISHED') {
          modelsPublished++;
        }
        } catch (itemErr) {
          modelsHeldForReview++;
          const msg = itemErr instanceof Error ? itemErr.message : String(itemErr);
          allNotes.push(`Isolated item error for ${summaryItem.makerworldModelId}: ${msg}`);
        }
      };

      let itemsToProcess = searchRes.items;
      if (onlyNew && searchRes.items.length > 0 && typeof prisma.makerWorldModel?.findMany === 'function') {
        const pageModelIds = searchRes.items.map((item) => item.makerworldModelId).filter(Boolean);
        const existingRows = await prisma.makerWorldModel.findMany({
          where: {
            makerworldModelId: { in: pageModelIds },
            product: {
              is: {
                deletedAt: null,
                publishStatus: { not: 'ARCHIVED' },
              },
            },
          },
          select: { makerworldModelId: true },
        });
        const existingSet = new Set(existingRows.map((r) => r.makerworldModelId));
        if (existingSet.size > 0) {
          const skippedCount = searchRes.items.filter((item) =>
            existingSet.has(item.makerworldModelId)
          ).length;
          modelsFetched += skippedCount;
          modelsSkippedExisting += skippedCount;
          itemsToProcess = searchRes.items.filter(
            (item) => !existingSet.has(item.makerworldModelId)
          );
        }
      }

      const itemConcurrency = 8;
      let itemCursor = 0;
      await Promise.all(
        Array.from({ length: Math.min(itemConcurrency, itemsToProcess.length) }, async () => {
          while (itemCursor < itemsToProcess.length) {
            const idx = itemCursor++;
            await processItem(itemsToProcess[idx]);
          }
        })
      );

      if (!searchRes.hasMore || !cursor) {
        break;
      }
    }

    const diagnosticWarning =
      modelsFetched > 0 && modelsCreated === 0 && modelsUpdated === 0 && allNotes.length > 0
        ? allNotes.slice(0, 3).join(' | ').slice(0, 500)
        : null;

    await prisma.catalogSyncLog.update({
      where: { id: syncLog.id },
      data: {
        modelsFetched,
        modelsCreated,
        modelsUpdated,
        modelsSkippedLicense,
        creditsOrRequestsUsed,
        status: 'SUCCEEDED',
        ...(diagnosticWarning ? { errorMessage: diagnosticWarning } : {}),
        finishedAt: new Date(),
      },
    });

    return {
      syncLogId: syncLog.id,
      modelsFetched,
      modelsCommerciallyVerified,
      modelsRejectedLicense,
      modelsHeldCommercialReview,
      modelsHeldImageRights,
      imagesVerifiedAndCached,
      modelsCreated,
      modelsUpdated,
      modelsPublished,
      modelsHeldForReview,
      modelsSkippedLicense,
      modelsSkippedExisting,
      creditsOrRequestsUsed,
      nextCursor: cursor,
      providerNotes: [...new Set(allNotes)],
    };
  } catch (err) {
    await prisma.catalogSyncLog.update({
      where: { id: syncLog.id },
      data: {
        modelsFetched,
        modelsCreated,
        modelsUpdated,
        modelsSkippedLicense,
        creditsOrRequestsUsed,
        status: 'FAILED',
        errorMessage: err instanceof Error ? err.message : 'Unknown sync error',
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}
