import 'dotenv/config';
import { loadEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import { createMakerWorldProvider } from '../src/integrations/makerworld/providerFactory.js';
import type {
  MakerWorldDesignMetadata,
  MakerWorldImageCandidate,
  MakerWorldPrintProfileSpec,
} from '../src/integrations/makerworld/types.js';
import { resolveStoreCategory } from '../src/services/categoryMapper.js';
import { buildProductDescription } from '../src/services/descriptionGenerator.js';
import { cacheProductImages } from '../src/services/imageCacheService.js';
import { verifyCommercialLicense } from '../src/services/licenseVerifier.js';
import { calculateProductPricing } from '../src/services/pricingEngine.js';
import {
  sanitizeMakerWorldModelForPipeline,
  selectPipelineImageUrls,
} from '../src/services/pipelineGuard.js';
import {
  detectFunctionalFitModel,
  resolveMaterialsFromProfiles,
  selectPrimaryAndVariantProfiles,
} from '../src/services/profileSelector.js';
import { syncProductVariants } from '../src/services/variantSyncService.js';

function readNum(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() && !Number.isNaN(Number(val))) return Number(val);
  return undefined;
}

function readStr(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function parseRawProfiles(rawModel: Record<string, unknown>): MakerWorldPrintProfileSpec[] {
  const list = Array.isArray(rawModel.printProfiles) ? rawModel.printProfiles : [];
  return list.map((p, idx) => {
    const rec = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
    const filaments = Array.isArray(rec.filaments) ? rec.filaments : [];
    const filamentTypes = [
      ...new Set(
        filaments
          .map((f) => (f && typeof f === 'object' ? readStr((f as Record<string, unknown>).type) : undefined))
          .filter((t): t is string => Boolean(t))
      ),
    ];
    const filamentColors = filaments
      .map((f) => (f && typeof f === 'object' ? readStr((f as Record<string, unknown>).color) : undefined))
      .filter((c): c is string => Boolean(c));

    const filamentListGrams = filaments.reduce<number>((sum, item) => {
      const g =
        item && typeof item === 'object'
          ? readNum((item as Record<string, unknown>).usedGrams)
          : undefined;
      return sum + (g ?? 0);
    }, 0);

    const timeSec = readNum(rec.printTimeSeconds ?? rec.predictionSeconds);
    const timeMin =
      readNum(rec.estimatedPrintTimeMinutes ?? rec.printTimeMinutes) ??
      (timeSec !== undefined ? Math.round(timeSec / 60) : undefined);

    const infillStr = readStr(rec.infillDensity);
    const infill = infillStr ? Number.parseFloat(infillStr.replace('%', '')) : undefined;

    return {
      profileId: readStr(rec.profileId ?? rec.id) ?? `profile-${idx + 1}`,
      title: readStr(rec.title ?? rec.name) ?? `Print Profile ${idx + 1}`,
      printerModel: readStr(rec.printerModel),
      nozzleDiameterMm: readNum(rec.nozzleDiameterMm ?? rec.nozzleDiameter),
      layerHeightMm: readNum(rec.layerHeightMm ?? rec.layerHeight),
      infillPercent: Number.isFinite(infill) ? infill : undefined,
      plateCount: readNum(rec.plateCount),
      estimatedFilamentGrams:
        readNum(rec.filamentGrams ?? rec.estimatedFilamentGrams) ??
        (filamentListGrams > 0 ? filamentListGrams : undefined),
      estimatedPrintTimeMinutes: timeMin,
      needsAms: typeof rec.needsAms === 'boolean' ? rec.needsAms : false,
      filamentColors,
      filamentTypes,
      isDefault: typeof rec.isDefault === 'boolean' ? rec.isDefault : undefined,
      isOfficial: typeof rec.isOfficial === 'boolean' ? rec.isOfficial : undefined,
      printCount: readNum(rec.printCount),
      downloadCount: readNum(rec.downloadCount),
      ratingScore: readNum(rec.ratingScore ?? rec.rating),
    };
  });
}

async function main() {
  const env = loadEnv();
  const prisma = getPrismaClient(env.DATABASE_URL);
  const provider = createMakerWorldProvider(env);

  const [storeCategories, pricingRules, models] = await Promise.all([
    prisma.category.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
    prisma.pricingRule.findMany({ where: { isActive: true } }),
    prisma.makerWorldModel.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        product: {
          include: {
            category: true,
            variants: true,
            priceBreakdown: true,
            images: true,
          },
        },
      },
    }),
  ]);

  const auditComparison: unknown[] = [];

  for (const mw of models) {
    const rawEnvelope =
      mw.rawPayload && typeof mw.rawPayload === 'object'
        ? (mw.rawPayload as Record<string, unknown>)
        : {};
    const rawModel =
      rawEnvelope.model && typeof rawEnvelope.model === 'object'
        ? (rawEnvelope.model as Record<string, unknown>)
        : rawEnvelope;

    const originalsCount = Array.isArray(rawModel.originals) ? rawModel.originals.length : 0;
    const hasContest = rawModel.contest !== null && rawModel.contest !== undefined;
    const tags = Array.isArray(rawModel.tags)
      ? rawModel.tags.filter((t): t is string => typeof t === 'string')
      : [];
    const categories = Array.isArray(rawModel.categories)
      ? rawModel.categories
          .map((c) =>
            typeof c === 'string'
              ? c
              : c && typeof c === 'object' && typeof (c as Record<string, unknown>).name === 'string'
              ? ((c as Record<string, unknown>).name as string)
              : null
          )
          .filter((c): c is string => Boolean(c))
      : [];

    const rawImages = Array.isArray(rawModel.images) ? rawModel.images : [];
    const imageCandidates: MakerWorldImageCandidate[] = rawImages
      .map((img): MakerWorldImageCandidate | null => {
        if (typeof img === 'string') {
          return {
            url: img,
            name: undefined,
            sourceScope: 'model_gallery' as const,
            isRealLifePhoto: null,
            explicitImageLicense: null,
          };
        }
        if (!img || typeof img !== 'object') return null;
        const rec = img as Record<string, unknown>;
        if (typeof rec.url !== 'string') return null;
        return {
          url: rec.url,
          name: typeof rec.name === 'string' ? rec.name : undefined,
          sourceScope: 'model_gallery' as const,
          isRealLifePhoto:
            typeof rec.isRealLifePhoto === 'boolean' ? rec.isRealLifePhoto : null,
          explicitImageLicense:
            typeof rec.imageLicense === 'string' ? rec.imageLicense : null,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);

    const coverUrl = readStr(rawModel.coverUrl ?? rawModel.coverImage);
    if (coverUrl && !imageCandidates.some((c) => c.url === coverUrl)) {
      imageCandidates.unshift({
        url: coverUrl,
        name: 'cover',
        sourceScope: 'model_cover' as const,
        isRealLifePhoto: null,
        explicitImageLicense: null,
      });
    }

    const parsedProfiles = parseRawProfiles(rawModel);

    const printsCount = mw.product?.externalPrintsCount ?? readNum(rawModel.printCount ?? rawModel.prints) ?? 0;

    const rawMetadata: MakerWorldDesignMetadata = {
      providerSource: 'fetchlayer',
      makerworldModelId: mw.makerworldModelId,
      makerworldUrl: mw.makerworldUrl,
      title: mw.designTitle,
      description:
        typeof rawModel.description === 'string' ? rawModel.description : undefined,
      creatorName: mw.creatorName,
      creatorUrl: mw.creatorUrl ?? undefined,
      categories,
      tags,
      imageUrls: imageCandidates.map((c) => c.url),
      imageCandidates,
      licenseType: mw.licenseType,
      licenseNote: mw.licenseNote ?? undefined,
      allowsRemixing: mw.allowsRemixing ?? undefined,
      originalsCount,
      hasContest,
      imageRightsVerified: false,
      descriptionRightsVerified: false,
      isExclusiveProgram: mw.isExclusiveProgram,
      isPrintable: true,
      downloadsCount: mw.downloadsCount,
      likesCount: mw.likesCount,
      printsCount,
      ratingAvg: Number(mw.ratingAvg),
      printProfiles: parsedProfiles,
      providerNotes: [],
      rawPayload: mw.rawPayload,
    };

    const guard = sanitizeMakerWorldModelForPipeline(rawMetadata);
    if (!guard.ok) {
      continue;
    }
    const metadata = guard.model;

    const autoPublishAll = env.MAKERWORLD_AUTO_PUBLISH_ALL;
    const allowOwnerApproved =
      env.MAKERWORLD_ALLOW_OWNER_APPROVED_MEDIA || autoPublishAll;

    const licenseCheck = verifyCommercialLicense(metadata, {
      autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
      allowOwnerApprovedMedia: allowOwnerApproved,
    });

    const targetCategory = resolveStoreCategory(
      metadata.categories,
      metadata.tags,
      metadata.title,
      storeCategories
    );
    const profileSelection = selectPrimaryAndVariantProfiles(
      parsedProfiles,
      targetCategory.slug
    );
    const primaryProfile = profileSelection.primaryProfile;
    const materialInfo = resolveMaterialsFromProfiles(
      primaryProfile,
      profileSelection.validCustomerProfiles,
      targetCategory.slug
    );
    const isFunctionalFit = detectFunctionalFitModel(metadata, targetCategory.slug);

    const rule =
      pricingRules.find((r) => r.categoryId === targetCategory.id && r.isActive) ??
      pricingRules.find((r) => r.isDefaultGlobal && r.isActive)!;

    const beforeSnapshot = mw.product
      ? {
          selectedProfileId: mw.selectedProfileId,
          estimatedFilamentG: mw.estimatedFilamentG ? Number(mw.estimatedFilamentG) : null,
          estimatedPrintTimeMin: mw.estimatedPrintTimeMin,
          baseMaterial: mw.product.baseMaterial,
          sellingPriceInr: mw.product.sellingPricePaise / 100,
          mrpInr: mw.product.mrpPaise / 100,
          needsSpecReview: mw.product.needsSpecReview,
          reviewCount: mw.product.reviewCount,
          variantsCount: mw.product.variants.length,
          publishStatus: mw.product.publishStatus,
        }
      : null;

    const isRemovedByOwner =
      mw.product?.publishStatus === 'ARCHIVED' ||
      mw.syncStatus === 'REMOVED_UPSTREAM';

    const hasStudioImage = Boolean(
      mw.product?.images.some((img) => img.rightsStatus === 'STUDIO_CREATED')
    );
    const effectiveMwImageRightsStatus = hasStudioImage
      ? 'STUDIO_CREATED'
      : autoPublishAll &&
        licenseCheck.imageRightsStatus === 'PENDING_REVIEW' &&
        selectPipelineImageUrls({
          model: metadata,
          autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
          selectedRenderUrls: licenseCheck.imagePolicy.selectedRenderUrls,
          autoPublishAllImported: autoPublishAll,
        }).length > 0
      ? 'OWNER_APPROVED'
      : licenseCheck.imageRightsStatus;

    await prisma.makerWorldModel.update({
      where: { id: mw.id },
      data: {
        canonicalLicenseName: licenseCheck.canonicalLicenseName,
        licenseDeedUrl: licenseCheck.licenseDeedUrl,
        originalsCount,
        hasContest,
        licenseAllowsCommercial: licenseCheck.allowsCommercial,
        commercialVerificationStatus: licenseCheck.status,
        imageRightsStatus: effectiveMwImageRightsStatus,
        syncStatus: isRemovedByOwner
          ? 'REMOVED_UPSTREAM'
          : licenseCheck.status === 'PROHIBITED' && !autoPublishAll
          ? 'BLOCKED_LICENSE'
          : 'ACTIVE',
        selectedProfileId: primaryProfile?.profileId,
        estimatedFilamentG: primaryProfile?.estimatedFilamentGrams,
        estimatedPrintTimeMin: primaryProfile?.estimatedPrintTimeMinutes,
        needsAms: primaryProfile?.needsAms ?? false,
        commercialEvidence: {
          ...licenseCheck.evidence,
          profileSelectionSummary: {
            selectedProfileId: primaryProfile?.profileId ?? null,
            selectedProfileTitle: primaryProfile?.title ?? null,
            excludedProfiles: profileSelection.excludedProfiles.map((e) => e.exclusionReason),
            suspiciousSpecNote: profileSelection.suspiciousSpecNote ?? null,
          },
          previousVerificationHistory: mw.commercialEvidence ?? null,
        } as unknown as object,
        mediaRightsNote: licenseCheck.mediaRightsNote,
      },
    });

    if (mw.product) {
      const pricing = calculateProductPricing({
        filamentGrams: primaryProfile?.estimatedFilamentGrams,
        printTimeMinutes: primaryProfile?.estimatedPrintTimeMinutes,
        rule,
        priceOverridePaise: mw.product.priceOverridePaise,
        materialCostMultiplier: materialInfo.materialCostMultiplier,
      });

      const needsSpecReview =
        pricing.needsSpecReview || Boolean(profileSelection.suspiciousSpecNote);

      const generated = buildProductDescription({
        model: metadata,
        categoryName: targetCategory.name,
        baseMaterial: materialInfo.baseMaterial,
        primaryProfile,
        descriptionRightsVerified: false,
        attributionRequired: licenseCheck.attributionRequired,
      });

      // Cache eligible pipeline-safe renders/gallery images automatically without requiring owner verification
      let imgCacheResult = { recorded: 0, cachedCount: 0 };
      const selectedUrls = selectPipelineImageUrls({
        model: metadata,
        autoImagePolicy: env.MAKERWORLD_AUTO_IMAGE_POLICY,
        selectedRenderUrls: licenseCheck.imagePolicy.selectedRenderUrls,
        autoPublishAllImported: autoPublishAll,
      });

      const cacheRights =
        effectiveMwImageRightsStatus === 'STUDIO_CREATED'
          ? 'OWNER_APPROVED'
          : effectiveMwImageRightsStatus;

      if (
        !isRemovedByOwner &&
        (autoPublishAll || licenseCheck.shouldAutoPublishCommercial) &&
        (cacheRights === 'VERIFIED' || cacheRights === 'OWNER_APPROVED') &&
        selectedUrls.length > 0
      ) {
        imgCacheResult = await cacheProductImages({
          prisma,
          productId: mw.product.id,
          imageUrls: selectedUrls,
          provider,
          rightsStatus: cacheRights,
          sourceType: 'MAKERWORLD',
          rightsNote: licenseCheck.imagePolicy.imageRightsReason,
        });
      }

      const readyCachedCount = await prisma.productImage.count({
        where: {
          productId: mw.product.id,
          rightsStatus: { in: ['VERIFIED', 'OWNER_APPROVED', 'STUDIO_CREATED'] },
          cacheStatus: 'CACHED',
          cachedStorageKey: { not: null },
        },
      });

      const nextImageRightsStatus = hasStudioImage
        ? 'STUDIO_CREATED'
        : effectiveMwImageRightsStatus;

      const nextPublishStatus =
        isRemovedByOwner
          ? 'ARCHIVED'
          : readyCachedCount > 0 &&
            (autoPublishAll ||
              (licenseCheck.shouldAutoPublishCommercial &&
                (nextImageRightsStatus === 'VERIFIED' ||
                  nextImageRightsStatus === 'OWNER_APPROVED' ||
                  nextImageRightsStatus === 'STUDIO_CREATED')))
          ? 'PUBLISHED'
          : 'PENDING_REVIEW';

      await prisma.product.update({
        where: { id: mw.product.id },
        data: {
          categoryId: targetCategory.id,
          baseMaterial: materialInfo.baseMaterial,
          compatibleMaterials: materialInfo.compatibleMaterials,
          isFunctionalFit,
          sourceProfileTitle: primaryProfile?.title?.slice(0, 300) ?? null,
          plateCount: primaryProfile?.plateCount ?? 1,
          filamentColorCount: Math.max(1, primaryProfile?.filamentColors.length ?? 1),
          mrpPaise: pricing.mrpPaise,
          sellingPricePaise: pricing.finalSellingPaise,
          discountPercent: pricing.discountPercent,
          needsSpecReview,
          specsSource: pricing.specsSource,
          imageRightsStatus: nextImageRightsStatus,
          publishStatus: nextPublishStatus,
          reviewCount: 0,
          externalPrintsCount: printsCount,
          shortDescription: generated.shortDescription.slice(0, 500),
          description: generated.description,
        },
      });

      await prisma.productPriceBreakdown.upsert({
        where: { productId: mw.product.id },
        create: {
          productId: mw.product.id,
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

      const variantsCount = await syncProductVariants({
        prisma,
        productId: mw.product.id,
        makerworldModelId: mw.makerworldModelId,
        categorySlug: targetCategory.slug,
        baseMaterial: materialInfo.baseMaterial,
        baseSellingPaise: pricing.finalSellingPaise,
        rule,
        validCustomerProfiles: profileSelection.validCustomerProfiles,
        isFunctionalFit,
      });

      const updatedVariants = await prisma.productVariant.findMany({
        where: { productId: mw.product.id },
        orderBy: { priceDeltaPaise: 'asc' },
      });

      auditComparison.push({
        makerworldModelId: mw.makerworldModelId,
        designTitle: mw.designTitle,
        commercialVerificationStatus: licenseCheck.status,
        imageRightsStatus: nextImageRightsStatus,
        publishStatus: nextPublishStatus,
        readyCachedImages: readyCachedCount,
        imgCacheResult,
        excludedProfiles: profileSelection.excludedProfiles.map((e) => e.exclusionReason),
        suspiciousSpecNote: profileSelection.suspiciousSpecNote ?? null,
        before: beforeSnapshot,
        after: {
          selectedProfileId: primaryProfile?.profileId ?? null,
          sourceProfileTitle: primaryProfile?.title ?? null,
          estimatedFilamentG: primaryProfile?.estimatedFilamentGrams ?? null,
          estimatedPrintTimeMin: primaryProfile?.estimatedPrintTimeMinutes ?? null,
          baseMaterial: materialInfo.baseMaterial,
          compatibleMaterials: materialInfo.compatibleMaterials,
          isFunctionalFit,
          sellingPriceInr: pricing.finalSellingPaise / 100,
          mrpInr: pricing.mrpPaise / 100,
          needsSpecReview,
          reviewCount: 0,
          externalPrintsCount: printsCount,
          variantsCount,
          variantPricesSummary: updatedVariants.map((v) => ({
            sku: v.sku,
            sizeLabel: v.sizeLabel,
            colorName: v.colorName,
            sellingInr: (v.sellingPricePaise ?? pricing.finalSellingPaise) / 100,
          })),
        },
      });
    }
  }

  console.log(JSON.stringify({ totalReconciled: auditComparison.length, auditComparison }, null, 2));
}

main()
  .catch((err) => {
    console.error('Reconcile failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });
