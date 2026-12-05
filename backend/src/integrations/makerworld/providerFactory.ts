import type { AppEnv } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { FetchLayerMakerWorldProvider } from './fetchlayer.provider.js';
import type { IMakerWorldProvider } from './types.js';

export function createMakerWorldProvider(env: AppEnv): IMakerWorldProvider {
  if (env.MAKERWORLD_PROVIDER === 'fetchlayer') {
    return new FetchLayerMakerWorldProvider({
      apiKey: env.FETCHLAYER_API_KEY ?? '',
      baseUrl: env.FETCHLAYER_BASE_URL,
    });
  }

  throw new AppError(
    `MakerWorld provider "${env.MAKERWORLD_PROVIDER}" is not implemented yet. Configure MAKERWORLD_PROVIDER=fetchlayer.`,
    501,
    'PROVIDER_NOT_IMPLEMENTED'
  );
}
