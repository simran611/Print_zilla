export type ProductBadge = 'Bestseller' | 'New' | 'Customizable' | 'Limited';

export type MaterialType =
  | 'PLA+'
  | 'Silk Gold PLA'
  | 'Matte Obsidian PLA'
  | 'Tough Resin'
  | 'Marble PLA'
  | 'Wood-Fill PLA'
  | 'PETG Translucent';

export interface ProductColorOption {
  name: string;
  hex: string;
}

export interface ProductSpecifications {
  material: MaterialType;
  dimensions: string;
  weight: string;
  layerResolution: string;
  finish: string;
  infill?: string;
  origin: string;
}

export interface Review {
  id: string;
  userName: string;
  rating: number;
  date: string;
  title: string;
  comment: string;
  variant: string;
  photoUrls?: string[];
  verifiedPurchase: boolean;
  helpfulCount: number;
}

export interface ProductQuestion {
  id: string;
  askerName: string;
  question: string;
  answer: string | null;
  answeredBy?: string | null;
  answeredAt?: string | null;
  helpfulCount: number;
  createdAt: string;
}

export interface ProductAttribution {
  creatorName: string;
  creatorUrl?: string;
  designTitle?: string;
  makerworldUrl: string;
  licenseType: string;
  canonicalLicenseName?: string;
  licenseDeedUrl?: string;
  attributionRequired: boolean;
  isPhysicalPrint: boolean;
  modificationsMade?: boolean;
  modificationsNote?: string;
  needsSpecReview?: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  categoryName: string;
  images: string[];
  fallbackImage?: string | null;
  originalPrice: number;
  price: number;
  pricePerGramInr?: number;
  isAutoPriced?: boolean;
  weightGrams?: number | null;
  heightMm?: number | null;
  nozzleDiameterMm?: number | null;
  layerHeightMm?: number | null;
  dimensionsText?: string | null;
  discountPercent: number;
  rating: number;
  reviewCount: number;
  externalPrintsCount?: number;
  compatibleMaterials?: string[];
  isFunctionalFit?: boolean;
  badges: ProductBadge[];
  sizes: string[];
  colors: ProductColorOption[];
  variantOptions?: {
    sku: string;
    sizeLabel: string;
    colorName: string;
    colorHex: string;
    material: string;
    price: number;
    priceDelta: number;
    estimatedFilamentG?: number | null;
    estimatedPrintTimeMin?: number | null;
    inStock?: boolean;
  }[];
  material: MaterialType;
  customizable: boolean;
  customizationHint?: string;
  inStock: boolean;
  stockCount: number;
  deliveryDays: string;
  tags: string[];
  sections: ('trending' | 'bestsellers' | 'new-arrivals' | 'personalized' | 'under-500')[];
  specifications: ProductSpecifications;
  reviews: Review[];
  questions?: ProductQuestion[];
  attribution?: ProductAttribution;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  itemCount: number;
  featured?: boolean;
}

export type SortOption =
  | 'popular'
  | 'rating'
  | 'price-asc'
  | 'price-desc'
  | 'newest'
  | 'discount';

export interface ProductFilterState {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  materials?: MaterialType[];
  colors?: string[];
  sizes?: string[];
  customizableOnly?: boolean;
  inStockOnly?: boolean;
  section?: string;
  sort?: SortOption;
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
  hasMore: boolean;
}
