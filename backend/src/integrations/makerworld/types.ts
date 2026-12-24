/**
 * Provider-independent MakerWorld integration contracts.
 * FetchLayer is the first implementation; API.SH or other providers can be
 * swapped in behind IMakerWorldProvider without altering sync or pricing code.
 */

export type CommercialLicenseStatus = 'VERIFIED' | 'UNCERTAIN' | 'PROHIBITED';

export interface MakerWorldPrintProfileSpec {
  profileId: string;
  title: string;
  printerModel?: string;
  nozzleDiameterMm?: number;
  layerHeightMm?: number;
  infillPercent?: number;
  plateCount?: number;
  estimatedFilamentGrams?: number;
  estimatedPrintTimeMinutes?: number;
  dimensionsText?: string;
  heightMm?: number;
  needsAms: boolean;
  filamentColors: string[];
  filamentTypes?: string[];
  isDefault?: boolean;
  isOfficial?: boolean;
  printCount?: number;
  downloadCount?: number;
  ratingScore?: number;
}

export interface MakerWorldImageCandidate {
  url: string;
  name?: string;
  sourceScope: 'model_cover' | 'model_gallery' | 'print_profile';
  isRealLifePhoto: boolean | null;
  explicitImageLicense?: string | null;
  explicitImageLicenseUrl?: string | null;
}

export interface MakerWorldDesignMetadata {
  providerSource: 'fetchlayer' | 'apish' | 'sketchfab' | 'thingiverse' | 'printables' | 'custom_site';
  makerworldModelId: string;
  makerworldUrl: string;
  title: string;
  summary?: string;
  description?: string;
  creatorName: string;
  creatorUrl?: string;
  categories: string[];
  tags: string[];
  imageUrls: string[];
  imageCandidates?: MakerWorldImageCandidate[];
  printFileUrl?: string;
  printFileName?: string;
  licenseType: string;
  licenseUrl?: string;
  licenseNote?: string;
  allowsRemixing?: boolean;
  originalsCount?: number;
  hasContest?: boolean;
  imageRightsVerified?: boolean;
  descriptionRightsVerified?: boolean;
  isExclusiveProgram: boolean;
  isPrintable: boolean;
  downloadsCount: number;
  likesCount: number;
  printsCount: number;
  ratingAvg: number;
  dimensionsText?: string;
  heightMm?: number;
  nozzleDiameterMm?: number;
  layerHeightMm?: number;
  estimatedFilamentGrams?: number;
  printProfiles: MakerWorldPrintProfileSpec[];
  providerNotes: string[];
  rawPayload: unknown;
}

export interface MakerWorldSearchParams {
  query: string;
  modelType?: '3d' | 'laser';
  categoryIds?: string[];
  sortBy?: 'relevance' | 'trending' | 'newest' | 'downloads' | 'likes' | 'prints' | 'boosts';
  licenses?: string[];
  printableOnly?: boolean;
  page?: number;
  limit?: number;
  cursor?: string;
}

export interface MakerWorldSearchResult {
  items: MakerWorldDesignMetadata[];
  nextCursor?: string;
  hasMore: boolean;
  providerNotes: string[];
  creditsOrRequestsUsed: number;
}

export interface MakerWorldCollectionResult extends MakerWorldSearchResult {
  collectionTitle?: string;
}

export interface MakerWorldCategoryNode {
  id: string;
  name: string;
  slug?: string;
  children?: MakerWorldCategoryNode[];
}

export interface IMakerWorldProvider {
  readonly providerName: 'fetchlayer' | 'apish' | 'sketchfab' | 'thingiverse' | 'printables' | 'custom_site';
  searchModels(params: MakerWorldSearchParams): Promise<MakerWorldSearchResult>;
  getCollectionModels?(params: {
    collection: string;
    limit?: number;
    cursor?: string;
  }): Promise<MakerWorldCollectionResult>;
  getModelById(makerworldModelIdOrUrl: string): Promise<{
    model: MakerWorldDesignMetadata | null;
    creditsOrRequestsUsed: number;
  }>;
  getCategories(): Promise<MakerWorldCategoryNode[]>;
  downloadMedia?(sourceUrl: string): Promise<{
    buffer: Buffer;
    contentType: string;
  }>;
}
