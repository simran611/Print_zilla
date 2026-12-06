import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { SketchfabCatalogProvider } from '../sketchfab/sketchfab.provider.js';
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

  throw new AppError(
    `Provider "${env.MAKERWORLD_PROVIDER}" is not implemented yet. Supported providers: fetchlayer, sketchfab.`,
    501,
    'PROVIDER_NOT_IMPLEMENTED'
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
    } else if (name === 'sketchfab') {
      providers.push(new SketchfabCatalogProvider({ apiToken: env.SKETCHFAB_API_TOKEN }));
    }
  }

  return providers.length > 0 ? providers : [createMakerWorldProvider(env)];
}
