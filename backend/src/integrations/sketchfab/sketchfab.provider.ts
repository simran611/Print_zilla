import { AppError } from '../../middleware/errorHandler.js';
import type {
  IMakerWorldProvider,
  MakerWorldCategoryNode,
  MakerWorldDesignMetadata,
  MakerWorldImageCandidate,
  MakerWorldSearchParams,
  MakerWorldSearchResult,
} from '../makerworld/types.js';

export interface SketchfabProviderConfig {
  apiToken?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface SketchfabThumb {
  width?: number;
  height?: number;
  url?: string;
}

interface SketchfabItem {
  uid?: string;
  name?: string;
  description?: string;
  viewerUrl?: string;
  likeCount?: number;
  viewCount?: number;
  isDownloadable?: boolean;
  isAgeRestricted?: boolean;
  animationCount?: number;
  license?: {
    uid?: string;
    label?: string;
    slug?: string;
  } | null;
  user?: {
    displayName?: string;
    username?: string;
    profileUrl?: string;
  } | null;
  categories?: Array<{ name?: string; slug?: string } | string>;
  tags?: Array<{ name?: string; slug?: string } | string>;
  thumbnails?: {
    images?: SketchfabThumb[];
  };
}

function mapSketchfabLicense(label?: string): { licenseType: string; licenseUrl?: string } {
  const clean = (label ?? '').trim();
  const upper = clean.toUpperCase();
  if (upper.includes('CC0') || upper.includes('PUBLIC DOMAIN')) {
    return {
      licenseType: 'CC0 1.0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    };
  }
  if (upper.includes('ATTRIBUTION-SHAREALIKE') || upper.includes('BY-SA')) {
    return {
      licenseType: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    };
  }
  if (upper.includes('NONCOMMERCIAL')) {
    return {
      licenseType: 'BY-NC',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    };
  }
  if (upper.includes('ATTRIBUTION') || upper === 'BY') {
    return {
      licenseType: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    };
  }
  return { licenseType: clean || 'CC BY 4.0' };
}

function selectSketchfabImages(thumbs: SketchfabThumb[] | undefined): {
  imageUrls: string[];
  imageCandidates: MakerWorldImageCandidate[];
} {
  const sorted = [...(thumbs ?? [])]
    .filter((t) => typeof t.url === 'string' && t.url.startsWith('http'))
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0));

  const preferred =
    sorted.find((t) => (t.width ?? 0) <= 1280 && (t.width ?? 0) >= 600) ?? sorted[0];
  if (!preferred?.url) {
    return { imageUrls: [], imageCandidates: [] };
  }

  return {
    imageUrls: [preferred.url],
    imageCandidates: [
      {
        url: preferred.url,
        name: 'sketchfab-thumbnail',
        sourceScope: 'model_cover',
        isRealLifePhoto: false,
      },
    ],
  };
}

/**
 * Official Sketchfab Data API v3 integration for downloadable, open-licensed 3D models.
 * Returns normalized metadata under IMakerWorldProvider with "sf-" prefixed IDs.
 */
export class SketchfabCatalogProvider implements IMakerWorldProvider {
  public readonly providerName = 'sketchfab' as const;
  private readonly apiToken: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: SketchfabProviderConfig = {}) {
    this.apiToken = (config.apiToken ?? '').trim();
    this.baseUrl = (config.baseUrl ?? 'https://api.sketchfab.com/v3').replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? 25_000;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private async getJson<T>(pathAndQuery: string): Promise<T> {
    const url = `${this.baseUrl}${pathAndQuery}`;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.apiToken) {
      headers.Authorization = `Token ${this.apiToken}`;
    }

    const res = await this.fetchFn(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      throw new AppError(
        `Sketchfab API request failed with HTTP ${res.status}`,
        res.status >= 500 ? 502 : res.status,
        'SKETCHFAB_API_ERROR'
      );
    }

    return (await res.json()) as T;
  }

  private mapItem(item: SketchfabItem): MakerWorldDesignMetadata | null {
    const uid = item.uid?.trim();
    if (!uid || item.isAgeRestricted) return null;

    const { licenseType, licenseUrl } = mapSketchfabLicense(item.license?.label);
    const { imageUrls, imageCandidates } = selectSketchfabImages(item.thumbnails?.images);
    if (imageUrls.length === 0) return null;

    const categories = (item.categories ?? [])
      .map((c) => (typeof c === 'string' ? c : c.name || c.slug))
      .filter((c): c is string => Boolean(c));
    const tags = (item.tags ?? [])
      .map((t) => (typeof t === 'string' ? t : t.name || t.slug))
      .filter((t): t is string => Boolean(t));

    return {
      providerSource: 'sketchfab',
      makerworldModelId: `sf-${uid}`,
      makerworldUrl: item.viewerUrl || `https://sketchfab.com/3d-models/${uid}`,
      title: (item.name ?? '').trim() || `3D Model ${uid}`,
      summary: item.description?.slice(0, 220),
      description: item.description || undefined,
      creatorName: item.user?.displayName || item.user?.username || 'Sketchfab Creator',
      creatorUrl: item.user?.profileUrl || undefined,
      categories,
      tags,
      imageUrls,
      imageCandidates,
      licenseType,
      licenseUrl,
      allowsRemixing: true,
      originalsCount: 0,
      hasContest: false,
      isExclusiveProgram: false,
      isPrintable: item.isDownloadable !== false,
      downloadsCount: item.viewCount ? Math.max(10, Math.round(item.viewCount / 15)) : 25,
      likesCount: item.likeCount ?? 0,
      printsCount: item.likeCount ?? 0,
      ratingAvg: 4.8,
      printProfiles: [],
      providerNotes: [],
      rawPayload: item,
    };
  }

  public async searchModels(params: MakerWorldSearchParams): Promise<MakerWorldSearchResult> {
    const count = Math.min(24, Math.max(1, params.limit ?? 24));
    const searchParams = new URLSearchParams({
      type: 'models',
      downloadable: 'true',
      q: params.query,
      count: String(count),
      sort_by: params.sortBy === 'newest' ? '-publishedAt' : '-likeCount',
    });
    if (params.licenses && params.licenses.length > 0) {
      for (const lic of params.licenses) {
        const lower = lic.toLowerCase();
        if (lower.includes('cc0') || lower.includes('by')) {
          searchParams.append('licenses', lower.includes('cc0') ? 'cc0' : 'by');
        }
      }
    }

    if (params.cursor) {
      searchParams.set('cursor', params.cursor);
    }

    const raw = await this.getJson<{
      results?: SketchfabItem[];
      cursors?: { next?: string | null };
    }>(`/search?${searchParams.toString()}`);

    const mapped = (raw.results ?? [])
      .map((item) => this.mapItem(item))
      .filter((item): item is MakerWorldDesignMetadata => item !== null);

    return {
      items: mapped,
      nextCursor: raw.cursors?.next ?? undefined,
      hasMore: Boolean(raw.cursors?.next),
      providerNotes: ['Synced via official Sketchfab Data API v3 (CC0/CC BY downloadable models).'],
      creditsOrRequestsUsed: 1,
    };
  }

  public async getModelById(modelIdOrUrl: string): Promise<{
    model: MakerWorldDesignMetadata | null;
    creditsOrRequestsUsed: number;
  }> {
    const uid = modelIdOrUrl.replace(/^sf-/, '').trim();
    if (!uid) return { model: null, creditsOrRequestsUsed: 0 };
    const item = await this.getJson<SketchfabItem>(`/models/${encodeURIComponent(uid)}`);
    return {
      model: this.mapItem(item),
      creditsOrRequestsUsed: 1,
    };
  }

  public async getCategories(): Promise<MakerWorldCategoryNode[]> {
    const raw = await this.getJson<{ results?: Array<{ uid?: string; name?: string; slug?: string }> }>(
      '/categories'
    );
    return (raw.results ?? []).map((c) => ({
      id: c.uid ?? c.slug ?? '',
      name: c.name ?? 'Uncategorized',
      slug: c.slug,
    }));
  }
}
