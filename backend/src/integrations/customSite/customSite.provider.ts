import { AppError } from '../../middleware/errorHandler.js';
import type {
  IMakerWorldProvider,
  MakerWorldCategoryNode,
  MakerWorldDesignMetadata,
  MakerWorldSearchParams,
  MakerWorldSearchResult,
} from '../makerworld/types.js';

export interface CustomSiteProviderConfig {
  feedUrl: string;
  siteName?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface CustomFeedItem {
  id?: string | number;
  title?: string;
  name?: string;
  url?: string;
  modelUrl?: string;
  description?: string;
  creatorName?: string;
  creator?: string;
  license?: string;
  categories?: string[];
  tags?: string[];
  images?: string[];
  imageUrl?: string;
  thumbnail?: string;
  stlUrl?: string;
  printFileUrl?: string;
  printFileName?: string;
  filamentGrams?: number;
  printTimeMinutes?: number;
  material?: string;
}

function isSafeFeedUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Connects any external 3D-printing website or JSON catalog feed to Print Zilla.
 * Accepts either a JSON array of models, `{ items: [...] }`, or `{ models: [...] }`.
 */
export class CustomSiteCatalogProvider implements IMakerWorldProvider {
  public readonly providerName = 'custom_site' as const;
  private readonly feedUrl: string;
  private readonly siteName: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: CustomSiteProviderConfig) {
    this.feedUrl = config.feedUrl.trim();
    this.siteName = config.siteName?.trim() || 'External 3D Store';
    this.timeoutMs = config.timeoutMs ?? 20_000;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private mapFeedItem(item: CustomFeedItem, idx: number): MakerWorldDesignMetadata {
    const rawId = String(item.id ?? idx + 1);
    const modelId = rawId.startsWith('site-') ? rawId : `site-${rawId}`;
    const images = [
      ...(Array.isArray(item.images) ? item.images : []),
      ...(item.imageUrl ? [item.imageUrl] : []),
      ...(item.thumbnail ? [item.thumbnail] : []),
    ].filter((u): u is string => typeof u === 'string' && isSafeFeedUrl(u));

    const printFileUrl = item.printFileUrl ?? item.stlUrl;

    return {
      providerSource: 'custom_site',
      makerworldModelId: modelId,
      makerworldUrl: item.modelUrl ?? item.url ?? this.feedUrl,
      title: item.title ?? item.name ?? `${this.siteName} Model ${rawId}`,
      summary: item.description?.slice(0, 220),
      description: item.description,
      creatorName: item.creatorName ?? item.creator ?? this.siteName,
      categories: Array.isArray(item.categories) && item.categories.length > 0 ? item.categories : ['3D Prints'],
      tags: Array.isArray(item.tags) ? item.tags : [],
      imageUrls: [...new Set(images)],
      imageCandidates: [...new Set(images)].map((url, imgIdx) => ({
        url,
        name: `img-${imgIdx}`,
        sourceScope: imgIdx === 0 ? 'model_cover' : 'model_gallery',
        isRealLifePhoto: false,
      })),
      printFileUrl: printFileUrl && isSafeFeedUrl(printFileUrl) ? printFileUrl : undefined,
      printFileName: item.printFileName ?? (printFileUrl ? `${modelId}.stl` : undefined),
      licenseType: item.license ?? 'CC BY 4.0',
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: 0,
      likesCount: 0,
      printsCount: 0,
      ratingAvg: 4.7,
      printProfiles: [
        {
          profileId: `${modelId}-default`,
          title: `${this.siteName} Standard Profile`,
          layerHeightMm: 0.2,
          infillPercent: 15,
          plateCount: 1,
          estimatedFilamentGrams: item.filamentGrams ?? 95,
          estimatedPrintTimeMinutes: item.printTimeMinutes ?? 180,
          needsAms: false,
          filamentColors: ['Obsidian Black', 'Pure White'],
          filamentTypes: [item.material ?? 'PLA+'],
        },
      ],
      providerNotes: [`Imported from ${this.siteName}`],
      rawPayload: item,
    };
  }

  public async searchModels(params: MakerWorldSearchParams): Promise<MakerWorldSearchResult> {
    if (!isSafeFeedUrl(this.feedUrl)) {
      throw new AppError('Invalid external website feed URL', 400, 'INVALID_FEED_URL');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const targetUrl = new URL(this.feedUrl);
      if (params.query) {
        targetUrl.searchParams.set('q', params.query);
      }

      const res = await this.fetchFn(targetUrl.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new AppError(
          `External feed ${this.feedUrl} returned HTTP ${res.status}`,
          502,
          'CUSTOM_SITE_SYNC_ERROR'
        );
      }

      const json = (await res.json()) as
        | CustomFeedItem[]
        | { items?: CustomFeedItem[]; models?: CustomFeedItem[]; products?: CustomFeedItem[] };

      const list = Array.isArray(json)
        ? json
        : json.items ?? json.models ?? json.products ?? [];

      const q = (params.query ?? '').trim().toLowerCase();
      const filtered = q
        ? list.filter((it) => {
            const hay = `${it.title ?? ''} ${it.name ?? ''} ${it.description ?? ''} ${(it.tags ?? []).join(' ')}`.toLowerCase();
            return hay.includes(q);
          })
        : list;

      const limit = Math.min(50, Math.max(1, params.limit ?? 20));
      const mapped = (filtered.length > 0 ? filtered : list)
        .slice(0, limit)
        .map((it, idx) => this.mapFeedItem(it, idx));

      return {
        items: mapped,
        hasMore: false,
        providerNotes: [`Synced ${mapped.length} models from ${this.siteName}`],
        creditsOrRequestsUsed: 1,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async getModelById(_id: string): Promise<{
    model: MakerWorldDesignMetadata | null;
    creditsOrRequestsUsed: number;
  }> {
    return { model: null, creditsOrRequestsUsed: 0 };
  }

  public async getCategories(): Promise<MakerWorldCategoryNode[]> {
    return [];
  }
}
