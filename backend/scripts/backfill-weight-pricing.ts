import 'dotenv/config';
import { loadEnv } from '../src/config/env.js';
import { disconnectPrisma, getPrismaClient } from '../src/db/prisma.js';
import { FetchLayerMakerWorldProvider } from '../src/integrations/makerworld/fetchlayer.provider.js';
import { extractSpecsFromStoredRawPayload } from '../src/services/makerworldSpecExtractor.js';
import { calculateProductPricing } from '../src/services/pricingEngine.js';
import { selectPrimaryAndVariantProfiles } from '../src/services/profileSelector.js';
import { syncProductVariants } from '../src/services/variantSyncService.js';

async function main() {
  const env = loadEnv();
  const prisma = getPrismaClient(env.DATABASE_URL);
  const fetchRemoteDetails = process.argv.includes('--fetch-details');
  const skipConverted = process.argv.includes('--skip-converted');
  const maxRemoteFetches = Number(
    process.argv.find((a) => a.startsWith('--max-remote='))?.split('=')[1] ?? '60'
  );

  let provider: FetchLayerMakerWorldProvider | null =
    fetchRemoteDetails && env.FETCHLAYER_API_KEY?.trim()
      ? new FetchLayerMakerWorldProvider({
          apiKey: env.FETCHLAYER_API_KEY.trim(),
          baseUrl: env.FETCHLAYER_BASE_URL,
        })
      : null;

  const rules = await prisma.pricingRule.findMany({ where: { isActive: true } });
  const globalRule = rules.find((r) => r.isDefaultGlobal) ?? rules[0];
  if (!globalRule) {
    throw new Error('No active pricing rule found');
  }

  const models = await prisma.makerWorldModel.findMany({
    where: { deletedAt: null },
    include: {
      product: {
        include: {
          category: true,
          variants: { select: { sku: true, sellingPricePaise: true }, take: 3 },
        },
      },
    },
  });

  let remoteFetched = 0;
  let updatedProducts = 0;
  let skippedProducts = 0;

  for (const mw of models) {
    if (!mw.product || mw.product.deletedAt) continue;

    if (
      skipConverted &&
      mw.product.variants.some((v) => /-W\d+G-/.test(v.sku)) &&
      mw.product.sellingPricePaise % 500 === 0
    ) {
      skippedProducts++;
      continue;
    }

    let specs = extractSpecsFromStoredRawPayload(mw.rawPayload, [
      mw.designTitle,
      mw.product.description,
    ]);

    if (
      provider &&
      mw.providerSource === 'fetchlayer' &&
      !specs.estimatedFilamentGrams &&
      remoteFetched < maxRemoteFetches
    ) {
      try {
        const detailRes = await provider.getModelById(mw.makerworldModelId);
        remoteFetched++;
        if (detailRes.model) {
          await prisma.makerWorldModel.update({
            where: { id: mw.id },
            data: { rawPayload: detailRes.model.rawPayload as object },
          });
          specs = extractSpecsFromStoredRawPayload(detailRes.model.rawPayload, [
            detailRes.model.title,
            detailRes.model.description,
          ]);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`Detail fetch skipped for ${mw.makerworldModelId}:`, msg);
        if (/exhausted|credits|402|401/i.test(msg)) {
          provider = null;
        }
      }
    }

    const categorySlug = mw.product.category.slug;
    const rule = rules.find((r) => r.categoryId === mw.product!.categoryId) ?? globalRule;
    const selection = selectPrimaryAndVariantProfiles(specs.profiles, categorySlug);
    const primary = selection.primaryProfile;
    const resolvedWeightG =
      primary?.estimatedFilamentGrams ??
      specs.estimatedFilamentGrams ??
      (mw.estimatedFilamentG ? Number(mw.estimatedFilamentG) : undefined);
    const resolvedTimeMin =
      primary?.estimatedPrintTimeMinutes ?? mw.estimatedPrintTimeMin ?? undefined;

    await prisma.makerWorldModel.update({
      where: { id: mw.id },
      data: {
        ...(resolvedWeightG ? { estimatedFilamentG: resolvedWeightG } : {}),
        ...(resolvedTimeMin ? { estimatedPrintTimeMin: resolvedTimeMin } : {}),
        ...(primary?.nozzleDiameterMm ?? specs.nozzleDiameterMm
          ? { nozzleDiameterMm: primary?.nozzleDiameterMm ?? specs.nozzleDiameterMm }
          : {}),
        ...(primary?.layerHeightMm ?? specs.layerHeightMm
          ? { layerHeightMm: primary?.layerHeightMm ?? specs.layerHeightMm }
          : {}),
        ...(primary?.heightMm ?? specs.heightMm
          ? { heightMm: primary?.heightMm ?? specs.heightMm }
          : {}),
        ...(primary?.dimensionsText ?? specs.dimensionsText
          ? { dimensionsText: (primary?.dimensionsText ?? specs.dimensionsText)!.slice(0, 160) }
          : {}),
      },
    });

    const pricing = calculateProductPricing({
      filamentGrams: resolvedWeightG,
      printTimeMinutes: resolvedTimeMin,
      rule,
      priceOverridePaise: mw.product.priceOverridePaise,
    });

    await prisma.product.update({
      where: { id: mw.product.id },
      data: {
        mrpPaise: pricing.mrpPaise,
        sellingPricePaise: pricing.finalSellingPaise,
        discountPercent: pricing.discountPercent,
        needsSpecReview: pricing.needsSpecReview,
        specsSource: pricing.specsSource,
      },
    });

    await syncProductVariants({
      prisma,
      productId: mw.product.id,
      makerworldModelId: mw.makerworldModelId,
      categorySlug,
      baseMaterial: mw.product.baseMaterial,
      baseWeightGrams: pricing.effectiveFilamentGrams,
      baseSellingPaise: pricing.finalSellingPaise,
      rule,
      validCustomerProfiles: selection.validCustomerProfiles,
      isFunctionalFit: mw.product.isFunctionalFit,
    });

    updatedProducts++;
  }

  console.log(
    JSON.stringify({
      totalModels: models.length,
      updatedProducts,
      skippedProducts,
      remoteFetched,
    })
  );

  await disconnectPrisma();
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
