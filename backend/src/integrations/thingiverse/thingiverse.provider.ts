import { AppError } from '../../middleware/errorHandler.js';
import type {
  IMakerWorldProvider,
  MakerWorldCategoryNode,
  MakerWorldDesignMetadata,
  MakerWorldSearchParams,
  MakerWorldSearchResult,
} from '../makerworld/types.js';

export interface ThingiverseProviderConfig {
  apiToken?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface ThingiverseItem {
  id?: number | string;
  name?: string;
  description?: string;
  public_url?: string;
  thumbnail?: string;
  preview_image?: string;
  like_count?: number;
  download_count?: number;
  make_count?: number;
  license?: string;
  creator?: {
    name?: string;
    public_url?: string;
  };
  tags?: Array<{ name?: string } | string>;
  categories?: Array<{ name?: string } | string>;
  files?: Array<{ name?: string; public_url?: string; download_url?: string }>;
}

export class ThingiverseCatalogProvider implements IMakerWorldProvider {
  public readonly providerName = 'thingiverse' as const;
  private readonly apiToken: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: ThingiverseProviderConfig = {}) {
    this.apiToken = (config.apiToken ?? '').trim();
    this.baseUrl = (config.baseUrl ?? 'https://api.thingiverse.com').replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? 20_000;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private assertToken(): void {
    if (!this.apiToken) {
      throw new AppError(
        'THINGIVERSE_API_TOKEN is not configured. Add your Thingiverse app token to sync Thingiverse models.',
        400,
        'THINGIVERSE_TOKEN_MISSING'
      );
    }
  }

  private async getJson<T>(pathAndQuery: string): Promise<T> {
    this.assertToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(`${this.baseUrl}${pathAndQuery}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.apiToken}`,
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new AppError(
          `Thingiverse API request failed with HTTP ${res.status}`,
          res.status >= 400 && res.status < 500 ? res.status : 502,
          'THINGIVERSE_UPSTREAM_ERROR'
        );
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private mapItem(item: ThingiverseItem): MakerWorldDesignMetadata {
    const id = String(item.id ?? '');
    const modelId = `tv-${id}`;
    const imageUrl = item.preview_image ?? item.thumbnail;
    const stlFile = item.files?.find((f) => /\.(stl|3mf|obj)$/i.test(f.name ?? ''));
    const tags = (item.tags ?? [])
      .map((t) => (typeof t === 'string' ? t : t.name ?? ''))
      .filter(Boolean);
    const categories = (item.categories ?? [])
      .map((c) => (typeof c === 'string' ? c : c.name ?? ''))
      .filter(Boolean);

    return {
      providerSource: 'thingiverse',
      makerworldModelId: modelId,
      makerworldUrl: item.public_url ?? `https://www.thingiverse.com/thing:${id}`,
      title: item.name?.trim() || `Thingiverse Design ${id}`,
      summary: item.description?.slice(0, 220),
      description: item.description,
      creatorName: item.creator?.name?.trim() || 'Thingiverse Creator',
      creatorUrl: item.creator?.public_url,
      categories: categories.length > 0 ? categories : ['3D Prints'],
      tags,
      imageUrls: imageUrl ? [imageUrl] : [],
      imageCandidates: imageUrl
        ? [
            {
              url: imageUrl,
              name: 'cover',
              sourceScope: 'model_cover',
              isRealLifePhoto: false,
            },
          ]
        : [],
      printFileUrl: stlFile?.download_url ?? stlFile?.public_url,
      printFileName: stlFile?.name ?? `${modelId}.stl`,
      licenseType: item.license || 'CC BY 4.0',
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: item.download_count ?? 0,
      likesCount: item.like_count ?? 0,
      printsCount: item.make_count ?? 0,
      ratingAvg: 4.6,
      printProfiles: [
        {
          profileId: `${modelId}-std`,
          title: 'Standard 0.20mm 3D Print Profile',
          layerHeightMm: 0.2,
          infillPercent: 15,
          plateCount: 1,
          estimatedFilamentGrams: 90,
          estimatedPrintTimeMinutes: 180,
          needsAms: false,
          filamentColors: ['Obsidian Black', 'Silk Gold', 'Pure White'],
          filamentTypes: ['PLA+'],
        },
      ],
      providerNotes: ['Imported from Thingiverse API'],
      rawPayload: item,
    };
  }

  public async searchModels(params: MakerWorldSearchParams): Promise<MakerWorldSearchResult> {
    const page = params.cursor ? Number(params.cursor) : params.page ?? 1;
    const perPage = Math.min(30, Math.max(1, params.limit ?? 10));
    const q = encodeURIComponent(params.query || '3d print');
    const raw = await this.getJson<{ hits?: ThingiverseItem[] } | ThingiverseItem[]>(
      `/search/${q}?type=thing&page=${page}&per_page=${perPage}&sort=popular`
    );
    const list = Array.isArray(raw) ? raw : raw.hits ?? [];
    const items = list.map((item) => this.mapItem(item));
    const nextCursor = items.length >= perPage ? String(page + 1) : undefined;
    return {
      items,
      nextCursor,
      hasMore: Boolean(nextCursor),
      providerNotes: [],
      creditsOrRequestsUsed: 1,
    };
  }

  public async getModelById(modelIdOrUrl: string): Promise<{
    model: MakerWorldDesignMetadata | null;
    creditsOrRequestsUsed: number;
  }> {
    const numericId = modelIdOrUrl.replace(/^tv-/, '').match(/\d+/)?.[0];
    if (!numericId) return { model: null, creditsOrRequestsUsed: 0 };
    const [thing, files] = await Promise.all([
      this.getJson<ThingiverseItem>(`/things/${numericId}`),
      this.getJson<Array<{ name?: string; public_url?: string; download_url?: string }>>(
        `/things/${numericId}/files`
      ).catch(() => []),
    ]);
    return {
      model: this.mapItem({ ...thing, files }),
      creditsOrRequestsUsed: 1,
    };
  }

  public async getCategories(): Promise<MakerWorldCategoryNode[]> {
    return [];
  }
}
