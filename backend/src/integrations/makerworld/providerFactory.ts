import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { CustomSiteCatalogProvider } from '../customSite/customSite.provider.js';
import { PrintablesCatalogProvider } from '../printables/printables.provider.js';
import { SketchfabCatalogProvider } from '../sketchfab/sketchfab.provider.js';
import { ThingiverseCatalogProvider } from '../thingiverse/thingiverse.provider.js';
import { FetchLayerMakerWorldProvider } from './fetchlayer.provider.js';
import type { IMakerWorldProvider } from './types.js';

export function createMakerWorldProvider(env: AppEnv): IMakerWorldProvider {
  if (env.MAKERWORLD_PROVIDER === 'fetchlayer') {
    return new FetchLayerMakerWorldProvider({
      apiKey: env.FETCHLAYER_API_KEY ?? '',
      baseUrl: env.FETCHLAYER_BASE_URL,
    });
  }

  if (env.MAKERWORLD_PROVIDER === 'sketchfab') {
    return new SketchfabCatalogProvider({
      apiToken: env.SKETCHFAB_API_TOKEN,
    });
  }

  if (env.MAKERWORLD_PROVIDER === 'thingiverse') {
    return new ThingiverseCatalogProvider({
      apiToken: env.THINGIVERSE_API_TOKEN,
    });
  }

  throw new AppError(
    `Provider "${env.MAKERWORLD_PROVIDER}" is not implemented yet. Supported providers: fetchlayer, sketchfab, thingiverse, custom_site.`,
    501,
    'PROVIDER_NOT_IMPLEMENTED'
  );
}

export function createProviderByType(
  env: AppEnv,
  providerType: string,
  options?: { feedUrl?: string; siteName?: string }
): IMakerWorldProvider {
  const normalized = providerType.trim().toLowerCase();
  if (normalized === 'fetchlayer' || normalized === 'makerworld' || normalized === 'bambulab') {
    return new FetchLayerMakerWorldProvider({
      apiKey: env.FETCHLAYER_API_KEY ?? '',
      baseUrl: env.FETCHLAYER_BASE_URL,
    });
  }
  if (normalized === 'sketchfab') {
    return new SketchfabCatalogProvider({
      apiToken: env.SKETCHFAB_API_TOKEN,
    });
  }
  if (normalized === 'thingiverse') {
    return new ThingiverseCatalogProvider({
      apiToken: env.THINGIVERSE_API_TOKEN,
    });
  }
  if (normalized === 'printables') {
    return new PrintablesCatalogProvider({
      apiUrl: env.PRINTABLES_API_URL || options?.feedUrl,
    });
  }
  if (normalized === 'custom_site' && options?.feedUrl) {
    return new CustomSiteCatalogProvider({
      feedUrl: options.feedUrl,
      siteName: options.siteName,
    });
  }

  throw new AppError(
    `Unsupported sync provider "${providerType}"`,
    400,
    'UNSUPPORTED_SYNC_PROVIDER'
  );
}

export function createCatalogProviders(env: AppEnv): IMakerWorldProvider[] {
  const configured = env.CATALOG_PROVIDERS.split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  const providers: IMakerWorldProvider[] = [];
  for (const name of configured) {
    if (name === 'fetchlayer' && env.FETCHLAYER_API_KEY?.trim()) {
      providers.push(
        new FetchLayerMakerWorldProvider({
          apiKey: env.FETCHLAYER_API_KEY.trim(),
          baseUrl: env.FETCHLAYER_BASE_URL,
        })
      );
    } else if (name === 'printables') {
      providers.push(new PrintablesCatalogProvider({ apiUrl: env.PRINTABLES_API_URL }));
    } else if (name === 'sketchfab') {
      providers.push(new SketchfabCatalogProvider({ apiToken: env.SKETCHFAB_API_TOKEN }));
    } else if (name === 'thingiverse' && env.THINGIVERSE_API_TOKEN?.trim()) {
      providers.push(
        new ThingiverseCatalogProvider({ apiToken: env.THINGIVERSE_API_TOKEN.trim() })
      );
    }
  }

  return providers.length > 0 ? providers : [createMakerWorldProvider(env)];
}
