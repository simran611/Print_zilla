import { apiGet, apiPost, resolveMediaUrl } from './apiClient';

export interface OwnerCatalogItem {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  priceInr: number;
  mrpInr: number;
  discountPercent?: number;
  isAutoPriced?: boolean;
  isAvailable?: boolean;
  inStock?: boolean;
  stockCount?: number;
  ratingAvg?: number;
  reviewCount?: number;
  weightGrams?: number | null;
  publishStatus: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
  needsSpecReview: boolean;
  variantsCount: number;
  thumbnailUrl: string | null;
  fallbackThumbnailUrl?: string | null;
  makerworldModelId: string | null;
  makerworldUrl: string | null;
  providerSource?: string | null;
  creatorName: string | null;
  licenseType: string | null;
  syncStatus: string | null;
  printFileName?: string | null;
  printFileUrl?: string | null;
  hasLocalPrintFile?: boolean;
}

export const ownerCatalogService = {
  async listProducts(signal?: AbortSignal): Promise<OwnerCatalogItem[]> {
    const data = await apiGet<{ items: OwnerCatalogItem[] }>(
      '/api/v1/owner/products',
      signal
    );
    return data.items.map((item) => ({
      ...item,
      thumbnailUrl: item.thumbnailUrl ? resolveMediaUrl(item.thumbnailUrl) : null,
      fallbackThumbnailUrl: item.fallbackThumbnailUrl
        ? resolveMediaUrl(item.fallbackThumbnailUrl)
        : null,
    }));
  },

  async removeProduct(id: string): Promise<void> {
    await apiPost(`/api/v1/owner/products/${encodeURIComponent(id)}/remove`);
  },

  async restoreProduct(id: string): Promise<void> {
    await apiPost(`/api/v1/owner/products/${encodeURIComponent(id)}/restore`);
  },
};
