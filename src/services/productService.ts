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
}

export interface ProductDetailResponse {
  product: Product;
  related: Product[];
  alsoBought: Product[];
}

export const productService = {
  async getCategories(signal?: AbortSignal): Promise<Category[]> {
    const data = await apiGet<{ items: Category[] }>('/api/v1/categories', signal);
    return data.items.map(normalizeCategory);
  },

  async getHomeData(signal?: AbortSignal): Promise<HomeCatalogResponse> {
    const data = await apiGet<HomeCatalogResponse>('/api/v1/home', signal);
    return {
      categories: data.categories.map(normalizeCategory),
      sections: {
        trending: data.sections.trending.map(normalizeProduct),
        bestsellers: data.sections.bestsellers.map(normalizeProduct),
        newArrivals: data.sections.newArrivals.map(normalizeProduct),
        personalized: data.sections.personalized.map(normalizeProduct),
        under500: data.sections.under500.map(normalizeProduct),
      },
    };
  },

  async getProductBySlugOrId(
    slugOrId: string,
    signal?: AbortSignal
  ): Promise<ProductDetailResponse> {
    const data = await apiGet<ProductDetailResponse>(
      `/api/v1/products/${encodeURIComponent(slugOrId)}`,
      signal
    );
    return {
      product: normalizeProduct(data.product),
      related: data.related.map(normalizeProduct),
      alsoBought: data.alsoBought.map(normalizeProduct),
    };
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

    const data = await apiGet<PaginatedResult<Product>>(
      `/api/v1/products?${params.toString()}`,
      signal
    );
    return {
      ...data,
      items: data.items.map(normalizeProduct),
    };
  },

  async searchSuggestions(
    query: string,
    signal?: AbortSignal
  ): Promise<{ products: Product[]; categories: Category[] }> {
    const q = query.trim();
    if (!q) {
      return { products: [], categories: [] };
    }
    const data = await apiGet<{ products: Product[]; categories: Category[] }>(
      `/api/v1/products/suggestions?q=${encodeURIComponent(q)}`,
      signal
    );
    return {
      products: data.products.map(normalizeProduct),
      categories: data.categories.map(normalizeCategory),
    };
  },
};
