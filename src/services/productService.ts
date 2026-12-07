import type { Category, PaginatedResult, Product, ProductFilterState } from '../types';
import { apiGet, resolveMediaUrl } from './apiClient';

function normalizeProduct(product: Product): Product {
  return {
    ...product,
    images: product.images.map(resolveMediaUrl),
  };
}

function normalizeCategory(cat: Category): Category {
  return {
    ...cat,
    image: resolveMediaUrl(cat.image),
  };
}

export interface HomeCatalogResponse {
  categories: Category[];
  sections: {
    trending: Product[];
    bestsellers: Product[];
    newArrivals: Product[];
    personalized: Product[];
    under500: Product[];
  };
  explore?: PaginatedResult<Product>;
}

export interface ProductDetailResponse {
  product: Product;
  related: Product[];
  alsoBought: Product[];
}

const CLIENT_CACHE_TTL_MS = 30_000;
const clientCache = new Map<string, { value: unknown; expiresAt: number }>();
const clientInFlight = new Map<string, Promise<unknown>>();

function getClientCached<T>(key: string): T | undefined {
  const entry = clientCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    clientCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setClientCached<T>(key: string, value: T): T {
  if (clientCache.size >= 80) {
    const oldest = clientCache.keys().next().value;
    if (oldest !== undefined) clientCache.delete(oldest);
  }
  clientCache.set(key, { value, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });
  return value;
}

export const productService = {
  async getCategories(signal?: AbortSignal): Promise<Category[]> {
    const cacheKey = 'categories';
    const hit = getClientCached<Category[]>(cacheKey);
    if (hit) return hit;

    const data = await apiGet<{ items: Category[] }>('/api/v1/categories', signal);
    return setClientCached(cacheKey, data.items.map(normalizeCategory));
  },

  async getHomeData(signal?: AbortSignal): Promise<HomeCatalogResponse> {
    const cacheKey = 'home';
    const hit = getClientCached<HomeCatalogResponse>(cacheKey);
    if (hit) return hit;

    const data = await apiGet<HomeCatalogResponse>('/api/v1/home', signal);
    const normalized: HomeCatalogResponse = {
      categories: data.categories.map(normalizeCategory),
      sections: {
        trending: data.sections.trending.map(normalizeProduct),
        bestsellers: data.sections.bestsellers.map(normalizeProduct),
        newArrivals: data.sections.newArrivals.map(normalizeProduct),
        personalized: data.sections.personalized.map(normalizeProduct),
        under500: data.sections.under500.map(normalizeProduct),
      },
      explore: data.explore
        ? {
            ...data.explore,
            items: data.explore.items.map(normalizeProduct),
          }
        : undefined,
    };
    return setClientCached(cacheKey, normalized);
  },

  async getProductBySlugOrId(
    slugOrId: string,
    signal?: AbortSignal
  ): Promise<ProductDetailResponse> {
    const cacheKey = `product:${slugOrId}`;
    const hit = getClientCached<ProductDetailResponse>(cacheKey);
    if (hit) return hit;

    const data = await apiGet<ProductDetailResponse>(
      `/api/v1/products/${encodeURIComponent(slugOrId)}`,
      signal
    );
    return setClientCached(cacheKey, {
      product: normalizeProduct(data.product),
      related: data.related.map(normalizeProduct),
      alsoBought: data.alsoBought.map(normalizeProduct),
    });
  },

  async queryProducts(
    filters: ProductFilterState = {},
    signal?: AbortSignal
  ): Promise<PaginatedResult<Product>> {
    const params = new URLSearchParams();
    if (filters.search?.trim()) params.set('q', filters.search.trim());
    if (filters.category && filters.category !== 'all') {
      params.set('category', filters.category);
    }
    if (filters.section) params.set('section', filters.section);
    if (typeof filters.minPrice === 'number') {
      params.set('minPrice', String(filters.minPrice));
    }
    if (typeof filters.maxPrice === 'number') {
      params.set('maxPrice', String(filters.maxPrice));
    }
    if (typeof filters.minRating === 'number') {
      params.set('minRating', String(filters.minRating));
    }
    if (filters.materials && filters.materials.length > 0) {
      params.set('materials', filters.materials.join(','));
    }
    if (filters.colors && filters.colors.length > 0) {
      params.set('colors', filters.colors.join(','));
    }
    if (filters.sizes && filters.sizes.length > 0) {
      params.set('sizes', filters.sizes.join(','));
    }
    if (filters.customizableOnly) params.set('customizableOnly', 'true');
    if (filters.inStockOnly) params.set('inStockOnly', 'true');
    if (filters.sort) params.set('sort', filters.sort);
    params.set('page', String(filters.page ?? 1));
    params.set('limit', String(filters.limit ?? 12));

    const queryString = params.toString();
    const cacheKey = `products:${queryString}`;
    const hit = getClientCached<PaginatedResult<Product>>(cacheKey);
    if (hit) return hit;

    const existingPromise = clientInFlight.get(cacheKey) as
      | Promise<PaginatedResult<Product>>
      | undefined;
    if (existingPromise && !signal?.aborted) {
      return existingPromise;
    }

    const requestPromise = (async () => {
      const data = await apiGet<PaginatedResult<Product>>(
        `/api/v1/products?${queryString}`,
        signal
      );
      return setClientCached(cacheKey, {
        ...data,
        items: data.items.map(normalizeProduct),
      });
    })().finally(() => {
      clientInFlight.delete(cacheKey);
    });

    if (!signal) {
      clientInFlight.set(cacheKey, requestPromise);
    }
    return requestPromise;
  },

  prefetchSearch(query: string): void {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    void this.queryProducts({
      search: trimmed,
      category: 'all',
      sort: 'popular',
      page: 1,
      limit: 24,
    }).catch(() => {});
  },

  async searchSuggestions(
    query: string,
    signal?: AbortSignal
  ): Promise<{ products: Product[]; categories: Category[] }> {
    const q = query.trim();
    if (!q) {
      return { products: [], categories: [] };
    }

    const cacheKey = `suggestions:${q.toLowerCase()}`;
    const hit = getClientCached<{ products: Product[]; categories: Category[] }>(cacheKey);
    if (hit) return hit;

    const data = await apiGet<{ products: Product[]; categories: Category[] }>(
      `/api/v1/products/suggestions?q=${encodeURIComponent(q)}`,
      signal
    );
    return setClientCached(cacheKey, {
      products: data.products.map(normalizeProduct),
      categories: data.categories.map(normalizeCategory),
    });
  },
};
