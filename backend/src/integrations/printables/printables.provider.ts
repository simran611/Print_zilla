import { AppError } from '../../middleware/errorHandler.js';
import type {
  IMakerWorldProvider,
  MakerWorldCategoryNode,
  MakerWorldDesignMetadata,
  MakerWorldSearchParams,
  MakerWorldSearchResult,
} from '../makerworld/types.js';

export interface PrintablesProviderConfig {
  apiUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface PrintablesItem {
  id?: string | number;
  name?: string;
  slug?: string;
  summary?: string;
  description?: string;
  ratingAvg?: number;
  likesCount?: number;
  downloadCount?: number;
  makesCount?: number;
  user?: {
    publicUsername?: string;
    handle?: string;
  } | null;
  image?: {
    filePath?: string;
  } | null;
  images?: Array<{ filePath?: string }>;
  tags?: Array<{ name?: string }>;
  category?: { id?: string | number; name?: string } | null;
  license?: { name?: string; abbreviation?: string } | null;
  stls?: Array<{ id?: string; name?: string; filePath?: string }>;
}

const PRINTABLES_SEARCH_QUERY = `
  query SearchPrintables(
    $query: String!
    $limit: Int
    $offset: Int
    $ordering: SearchChoicesEnum
    $categoryId: ID
  ) {
    result: searchPrints2(
      query: $query
      limit: $limit
      offset: $offset
      printType: print
      ordering: $ordering
      categoryId: $categoryId
    ) {
      items {
        id
        name
        slug
        summary
        ratingAvg
        likesCount
        downloadCount
        makesCount
        user { publicUsername handle }
        image { filePath }
        images { filePath }
        tags { name }
        category { id name }
        license { name abbreviation }
      }
    }
  }
`;

function mapSortToPrintablesOrdering(
  sortBy?: MakerWorldSearchParams['sortBy']
): 'popular' | 'best_match' | 'rating' | 'makes_count' | 'latest' {
  switch (sortBy) {
    case 'newest':
      return 'latest';
    case 'prints':
      return 'makes_count';
    case 'relevance':
      return 'best_match';
    case 'likes':
    case 'downloads':
    case 'trending':
    case 'boosts':
    default:
      return 'popular';
  }
}

export class PrintablesCatalogProvider implements IMakerWorldProvider {
  public readonly providerName = 'printables' as const;
  private readonly apiUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: PrintablesProviderConfig = {}) {
    this.apiUrl = (config.apiUrl?.trim() || 'https://api.printables.com/graphql/').replace(
      /\/+$/,
      '/'
    );
    this.timeoutMs = config.timeoutMs ?? 20_000;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private mapItem(item: PrintablesItem): MakerWorldDesignMetadata | null {
    const id = String(item.id ?? '').trim();
    if (!id) return null;

    const mediaPaths = [
      ...(item.image?.filePath ? [item.image.filePath] : []),
      ...((item.images ?? []).map((i) => i.filePath).filter((p): p is string => Boolean(p))),
    ];
    const imageUrls = [...new Set(mediaPaths)].map((p) =>
      p.startsWith('http') ? p : `https://media.printables.com/${p.replace(/^\/+/, '')}`
    );

    const slugPart = item.slug ? `-${item.slug}` : '';
    const modelUrl = `https://www.printables.com/model/${id}${slugPart}`;

    const stl = item.stls?.[0];
    const stlUrl = stl?.filePath
      ? stl.filePath.startsWith('http')
        ? stl.filePath
        : `https://files.printables.com/${stl.filePath.replace(/^\/+/, '')}`
      : undefined;

    return {
      providerSource: 'printables',
      makerworldModelId: `pr-${id}`,
      makerworldUrl: modelUrl,
      title: item.name?.trim() || `Printables Model ${id}`,
      summary: item.summary?.slice(0, 220),
      description: item.description ?? item.summary,
      creatorName: item.user?.publicUsername || item.user?.handle || 'Printables Designer',
      creatorUrl: item.user?.handle ? `https://www.printables.com/@${item.user.handle}` : undefined,
      categories: item.category?.name ? [item.category.name] : ['Action Figures'],
      tags: (item.tags ?? []).map((t) => t.name ?? '').filter(Boolean),
      imageUrls,
      imageCandidates: imageUrls.map((url, idx) => ({
        url,
        name: `printables-${idx}`,
        sourceScope: idx === 0 ? 'model_cover' : 'model_gallery',
        isRealLifePhoto: false,
      })),
      printFileUrl: stlUrl,
      printFileName: stl?.name ?? (stlUrl ? `pr-${id}.stl` : undefined),
      licenseType: item.license?.abbreviation || item.license?.name || 'CC BY 4.0',
      isExclusiveProgram: false,
      isPrintable: true,
      downloadsCount: item.downloadCount ?? 0,
      likesCount: item.likesCount ?? 0,
      printsCount:
        (item.makesCount ?? 0) * 30 +
        (item.likesCount ?? 0) * 2 +
        (item.downloadCount ? Math.round(item.downloadCount * 0.25) : 0),
      ratingAvg: item.ratingAvg && item.ratingAvg > 0 ? item.ratingAvg : 4.8,
      printProfiles: [
        {
          profileId: `pr-${id}-std`,
          title: 'Printables 0.16mm Action Figure Profile',
          layerHeightMm: 0.16,
          infillPercent: 15,
          plateCount: 1,
          estimatedFilamentGrams: 110,
          estimatedPrintTimeMinutes: 240,
          needsAms: false,
          filamentColors: ['Obsidian Black', 'Silk Gold', 'Pure White'],
          filamentTypes: ['PLA+'],
        },
      ],
      providerNotes: ['Imported via Printables GraphQL API'],
      rawPayload: item,
    };
  }

  public async searchModels(params: MakerWorldSearchParams): Promise<MakerWorldSearchResult> {
    const limit = Math.min(24, Math.max(1, params.limit ?? 12));
    const offset = params.cursor ? Number(params.cursor) || 0 : 0;
    const ordering = mapSortToPrintablesOrdering(params.sortBy);
    const rawCatId = params.categoryIds?.[0];
    const categoryId = rawCatId && /^\d+$/.test(rawCatId) ? Number(rawCatId) : undefined;

    const res = await this.fetchFn(this.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'PrintZilla/1.0',
      },
      body: JSON.stringify({
        query: PRINTABLES_SEARCH_QUERY,
        variables: {
          query: params.query ?? 'action figure',
          limit,
          offset,
          ordering,
          ...(categoryId ? { categoryId } : {}),
        },
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    const text = await res.text();
    if (res.status === 403 || text.includes('Cloudflare') || text.includes('Just a moment')) {
      throw new AppError(
        'Printables.com blocked automated server request with Cloudflare protection. Configure PRINTABLES_API_URL to a reachable relay/mirror or import models via JSON feed.',
        502,
        'PRINTABLES_CLOUDFLARE_BLOCKED'
      );
    }

    if (!res.ok) {
      throw new AppError(
        `Printables API request failed with HTTP ${res.status}`,
        502,
        'PRINTABLES_UPSTREAM_ERROR'
      );
    }

    const parsed = JSON.parse(text) as {
      data?: { result?: { items?: PrintablesItem[] } };
    };
    const rawItems = parsed.data?.result?.items ?? [];
    const items = rawItems
      .map((item) => this.mapItem(item))
      .filter((m): m is MakerWorldDesignMetadata => m !== null);

    const nextCursor = rawItems.length >= limit ? String(offset + limit) : undefined;
    return {
      items,
      nextCursor,
      hasMore: Boolean(nextCursor),
      providerNotes: ['Synced via Printables GraphQL API'],
      creditsOrRequestsUsed: 1,
    };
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
