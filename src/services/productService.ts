import { BOOTSTRAP_CATEGORIES, BOOTSTRAP_HOME_DATA } from '../data/bootstrapCatalog';
import type { Category, PaginatedResult, Product, ProductFilterState, ProductQuestion, Review } from '../types';
import { apiGet, apiPost, resolveMediaUrl } from './apiClient';

const LAMP_TITLE_REGEX = /\b(lamp|lamps|lantern|lanterns|l[aá]mpara|l[aá]mparas|lightbox|light\s*box)\b/i;
const HELMET_PRIMARY_REGEX =
  /\b(helmet|helmets|wearable\s+(?:mask|helmet)|cosplay\s+(?:mask|helmet)|(?:full[\s-]*head|life[\s-]*size)\s+(?:mask|helmet)|gladiator\s+mask|combat\s+mask|dr\.?\s*doom\s+mask|sakura\s+mask)\b/i;
const HELMET_CONTEXT_MASK_REGEX =
  /\bmask\b(?=.*\b(wearable|cosplay|oni|doom|cyberpunk|tactical|samurai|iron\s*man|spider[\s-]*man|batman)\b)|\b(wearable|cosplay|oni|doom|cyberpunk|tactical|samurai|iron\s*man|spider[\s-]*man|batman)\b(?=.*\bmask\b)/i;
const HELMET_NON_WEARABLE_REGEX =
  /\b(stand|holder|controller\s*holder|controllerholder|wall[\s-]*mount|hook|mount|keychain|keyring|display\s*base|plaque)\b/i;

function isHelmetTitle(name: string): boolean {
  if (!name || HELMET_NON_WEARABLE_REGEX.test(name)) return false;
  return HELMET_PRIMARY_REGEX.test(name) || HELMET_CONTEXT_MASK_REGEX.test(name);
}
const EXCLUDED_DUMMY_REGEX =
  /\b(dummy[\s-]*13|bambu[\s-]*13|lucky[\s-]*13|mini[\s-]*13|blank[\s-]*man|kit[\s-]*card)\b/i;

function isExcludedDummyProduct(product: Product): boolean {
  if (EXCLUDED_DUMMY_REGEX.test(product.name)) return true;
  return (product.tags ?? []).some((t) => EXCLUDED_DUMMY_REGEX.test(t));
}

function normalizeProduct(product: Product): Product {
  const base: Product = {
    ...product,
    images: product.images.map(resolveMediaUrl),
    fallbackImage: product.fallbackImage ? resolveMediaUrl(product.fallbackImage) : undefined,
  };

  // Upgrade offline/bootstrap fallback records that still carry legacy gram sizes
  const hasLegacyGramSizes =
    base.sizes.length > 0 && base.sizes.every((s) => /^\d+g$/i.test(s.trim()));
  if (hasLegacyGramSizes && base.categoryId !== 'keychains') {
    const isLamp =
      base.categoryId === 'lamps-lighting' || LAMP_TITLE_REGEX.test(base.name);
    if (isLamp) {
      return {
        ...base,
        price: 1599,
        originalPrice: 1999,
        discountPercent: 20,
        sizes: ['Standard'],
        variantOptions: [],
      };
    }
    if (isHelmetTitle(base.name)) {
      return {
        ...base,
        price: 1200,
        originalPrice: 1500,
        discountPercent: 20,
        sizes: ['Full Human Head Size'],
        variantOptions: [],
      };
    }
    return {
      ...base,
      price: 899,
      originalPrice: 1129,
      discountPercent: 20,
      sizes: ['8 cm', '10 cm', '15 cm'],
    };
  }

  return base;
}

function normalizeCategory(cat: Category): Category {
  return {
    ...cat,
    image: resolveMediaUrl(cat.image),
  };
}

export interface HomeCatalogResponse {
  categories: Category[];
  heroSlides?: Product[];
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

const CLIENT_CACHE_TTL_MS = 180_000;
const SWR_STORAGE_PREFIX = 'printora_swr_v5:';
const SESSION_CACHE_PREFIX = 'printora_nav_v5:';
const SWR_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const clientCache = new Map<string, { value: unknown; expiresAt: number }>();
const clientInFlight = new Map<string, Promise<unknown>>();

function readSessionNavCache<T>(key: string): T | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function writeSessionNavCache<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function buildProductsQueryString(filters: ProductFilterState = {}): string {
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
  return params.toString();
}

function normalizeHomeResponse(data: HomeCatalogResponse): HomeCatalogResponse {
  const cleanList = (list: Product[]) =>
    list.filter((p) => !isExcludedDummyProduct(p)).map(normalizeProduct);
  return {
    categories: data.categories.map(normalizeCategory),
    heroSlides: Array.isArray(data.heroSlides) ? cleanList(data.heroSlides) : undefined,
    sections: {
      trending: cleanList(data.sections.trending),
      bestsellers: cleanList(data.sections.bestsellers),
      newArrivals: cleanList(data.sections.newArrivals),
      personalized: cleanList(data.sections.personalized),
      under500: cleanList(data.sections.under500),
    },
    explore: data.explore
      ? {
          ...data.explore,
          items: cleanList(data.explore.items),
        }
      : undefined,
  };
}

function readPersistentCache<T>(key: string): T | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(`${SWR_STORAGE_PREFIX}${key}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { savedAt?: number; value?: T };
    if (!parsed || typeof parsed.savedAt !== 'number' || parsed.value === undefined) {
      return undefined;
    }
    if (Date.now() - parsed.savedAt > SWR_MAX_AGE_MS) {
      window.localStorage.removeItem(`${SWR_STORAGE_PREFIX}${key}`);
      return undefined;
    }
    return parsed.value;
  } catch {
    return undefined;
  }
}

function writePersistentCache<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${SWR_STORAGE_PREFIX}${key}`,
      JSON.stringify({ savedAt: Date.now(), value })
    );
  } catch {
    // ignore storage quota errors
  }
}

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
  getInitialHomeData(): HomeCatalogResponse {
    const memHit = getClientCached<HomeCatalogResponse>('home');
    if (memHit && memHit.categories.length > 0) return memHit;

    const stored = readPersistentCache<HomeCatalogResponse>('home');
    if (stored && stored.categories.length > 0) {
      return normalizeHomeResponse(stored);
    }

    return normalizeHomeResponse(BOOTSTRAP_HOME_DATA);
  },

  getInitialCategories(): Category[] {
    const memHit = getClientCached<Category[]>('categories');
    if (memHit && memHit.length > 0) return memHit;

    const stored = readPersistentCache<Category[]>('categories');
    if (stored && stored.length > 0) {
      return stored.map(normalizeCategory);
    }

    const storedHome = readPersistentCache<HomeCatalogResponse>('home');
    if (storedHome && storedHome.categories.length > 0) {
      return storedHome.categories.map(normalizeCategory);
    }

    return BOOTSTRAP_CATEGORIES.map(normalizeCategory);
  },

  getInitialDefaultProducts(): PaginatedResult<Product> {
    const home = this.getInitialHomeData();
    if (home.explore && home.explore.items.length > 0) {
      return home.explore;
    }
    return { items: [], total: 0, page: 1, totalPages: 1, hasMore: false };
  },

  async getCategories(
    signal?: AbortSignal,
    options?: { forceRefresh?: boolean }
  ): Promise<Category[]> {
    const cacheKey = 'categories';
    if (!options?.forceRefresh) {
      const hit = getClientCached<Category[]>(cacheKey);
      if (hit) return hit;
    }

    const data = await apiGet<{ items: Category[] }>('/api/v1/categories', signal);
    const normalized = data.items.map(normalizeCategory);
    writePersistentCache(cacheKey, data.items);
    return setClientCached(cacheKey, normalized);
  },

  async getHomeData(
    signal?: AbortSignal,
    options?: { forceRefresh?: boolean }
  ): Promise<HomeCatalogResponse> {
    const cacheKey = 'home';
    if (!options?.forceRefresh) {
      const hit = getClientCached<HomeCatalogResponse>(cacheKey);
      if (hit) return hit;
    }

    const existingPromise = clientInFlight.get(cacheKey) as
      | Promise<HomeCatalogResponse>
      | undefined;
    if (existingPromise && !signal?.aborted) {
      return existingPromise;
    }

    const requestPromise = (async () => {
      const data = await apiGet<HomeCatalogResponse>('/api/v1/home', signal);
      const normalized = normalizeHomeResponse(data);
      writePersistentCache(cacheKey, data);
      if (data.categories.length > 0) {
        writePersistentCache('categories', data.categories);
        setClientCached('categories', normalized.categories);
      }
      return setClientCached(cacheKey, normalized);
    })().finally(() => {
      clientInFlight.delete(cacheKey);
    });

    if (!signal) {
      clientInFlight.set(cacheKey, requestPromise);
    }
    return requestPromise;
  },

  getCachedProductDetail(slugOrId: string): ProductDetailResponse | undefined {
    const cacheKey = `product:${slugOrId}`;
    const mem = getClientCached<ProductDetailResponse>(cacheKey);
    if (mem) return mem;
    const sess = readSessionNavCache<ProductDetailResponse>(cacheKey);
    if (sess?.product) {
      return {
        product: normalizeProduct(sess.product),
        related: (sess.related ?? []).map(normalizeProduct),
        alsoBought: (sess.alsoBought ?? []).map(normalizeProduct),
      };
    }
    return undefined;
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
    const normalized = {
      product: normalizeProduct(data.product),
      related: data.related.map(normalizeProduct),
      alsoBought: data.alsoBought.map(normalizeProduct),
    };
    writeSessionNavCache(cacheKey, data);
    return setClientCached(cacheKey, normalized);
  },

  getCachedProducts(filters: ProductFilterState = {}): PaginatedResult<Product> | undefined {
    const queryString = buildProductsQueryString(filters);
    const cacheKey = `products:${queryString}`;
    const mem = getClientCached<PaginatedResult<Product>>(cacheKey);
    if (mem) return mem;
    const sess = readSessionNavCache<PaginatedResult<Product>>(cacheKey);
    if (sess && Array.isArray(sess.items) && sess.items.length > 0) {
      return {
        ...sess,
        items: sess.items.filter((p) => !isExcludedDummyProduct(p)).map(normalizeProduct),
      };
    }
    return undefined;
  },

  async queryProducts(
    filters: ProductFilterState = {},
    signal?: AbortSignal
  ): Promise<PaginatedResult<Product>> {
    const queryString = buildProductsQueryString(filters);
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
      const normalized = {
        ...data,
        items: data.items.filter((p) => !isExcludedDummyProduct(p)).map(normalizeProduct),
      };
      writeSessionNavCache(cacheKey, data);
      return setClientCached(cacheKey, normalized);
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

  async submitReview(
    slugOrId: string,
    payload: {
      rating: number;
      title: string;
      comment: string;
      variantLabel?: string;
      photoUrls?: string[];
    }
  ): Promise<{ review: Review; rating: number; reviewCount: number }> {
    const res = await apiPost<{ review: Review; rating: number; reviewCount: number }>(
      `/api/v1/products/${encodeURIComponent(slugOrId)}/reviews`,
      payload
    );
    clientCache.delete(`product:${slugOrId}`);
    clientCache.delete('home');
    return res;
  },

  async markReviewHelpful(reviewId: string): Promise<{ id: string; helpfulCount: number }> {
    return apiPost(`/api/v1/reviews/${encodeURIComponent(reviewId)}/helpful`, {});
  },

  async askQuestion(
    slugOrId: string,
    payload: { question: string; askerName?: string }
  ): Promise<{ question: ProductQuestion }> {
    const res = await apiPost<{ question: ProductQuestion }>(
      `/api/v1/products/${encodeURIComponent(slugOrId)}/questions`,
      payload
    );
    clientCache.delete(`product:${slugOrId}`);
    return res;
  },

  async markQuestionHelpful(questionId: string): Promise<{ id: string; helpfulCount: number }> {
    return apiPost(`/api/v1/questions/${encodeURIComponent(questionId)}/helpful`, {});
  },

  async checkPincode(pinCode: string): Promise<{
    pinCode: string;
    serviceable: boolean;
    zone: string;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
    estimatedDeliveryText: string;
    codAvailable: boolean;
    expressCourier: string;
  }> {
    return apiGet(`/api/v1/pincode/${encodeURIComponent(pinCode.trim())}`);
  },

  async subscribeStockAlert(
    slugOrId: string,
    payload: { email?: string; phone?: string }
  ): Promise<{ subscribed: boolean; productName: string }> {
    return apiPost(`/api/v1/products/${encodeURIComponent(slugOrId)}/stock-alert`, payload);
  },
};
