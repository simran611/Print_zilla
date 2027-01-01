import { AppError } from '../../middleware/errorHandler.js';
import {
  extractDimensionsAndHeight,
  extractWeightAndNozzleFromText,
} from '../../services/makerworldSpecExtractor.js';
import type {
  IMakerWorldProvider,
  MakerWorldCategoryNode,
  MakerWorldCollectionResult,
  MakerWorldDesignMetadata,
  MakerWorldImageCandidate,
  MakerWorldPrintProfileSpec,
  MakerWorldSearchParams,
  MakerWorldSearchResult,
} from './types.js';

export interface FetchLayerProviderConfig {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
}

interface FetchLayerErrorBody {
  error?: string;
  code?: string;
  retryable?: boolean;
  requestId?: string;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArray(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function readString(obj: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return undefined;
}

function readIdString(obj: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(Math.trunc(v));
  }
  return undefined;
}

function extractMakerWorldIdFromUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const match = url.match(/\/models\/(\d+)/i);
  return match?.[1];
}

function readNumber(obj: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return undefined;
}

function readBoolean(obj: Record<string, unknown>, ...keys: string[]): boolean | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'boolean') return v;
  }
  return undefined;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

export class FetchLayerMakerWorldProvider implements IMakerWorldProvider {
  public readonly providerName = 'fetchlayer' as const;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: FetchLayerProviderConfig) {
    this.apiKey = config.apiKey.trim();
    this.baseUrl = (config.baseUrl ?? 'https://api.fetchlayer.dev').replace(/\/+$/, '');
    this.timeoutMs = config.timeoutMs ?? 120_000;
    this.maxRetries = config.maxRetries ?? 2;
    this.fetchFn = config.fetchImpl ?? fetch;
  }

  private assertApiKey(): void {
    if (!this.apiKey) {
      throw new AppError(
        'FETCHLAYER_API_KEY is not configured. Add your free FetchLayer key to backend/.env before running MakerWorld sync.',
        400,
        'FETCHLAYER_KEY_MISSING'
      );
    }
  }

  private async postJson<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
    this.assertApiKey();
    const url = `${this.baseUrl}/makerworld${endpoint}`;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const res = await this.fetchFn(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (res.ok) {
          return (await res.json()) as T;
        }

        const errBody = (await res.json().catch(() => ({}))) as FetchLayerErrorBody;
        const retryable =
          res.status === 429 || res.status === 503 || errBody.retryable === true;

        if (retryable && attempt < this.maxRetries) {
          const retryAfterSec = Number(res.headers.get('retry-after') ?? '2');
          const waitMs = Math.min(10_000, Math.max(500, retryAfterSec * 1000 * (attempt + 1)));
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }

        throw new AppError(
          errBody.error || `FetchLayer request failed with HTTP ${res.status}`,
          res.status >= 400 && res.status < 500 ? res.status : 502,
          errBody.code ? `FETCHLAYER_${errBody.code.toUpperCase()}` : 'FETCHLAYER_UPSTREAM_ERROR',
          { requestId: errBody.requestId, status: res.status }
        );
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (attempt < this.maxRetries) {
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
          continue;
        }
        throw new AppError(
          err instanceof Error ? `FetchLayer network error: ${err.message}` : 'FetchLayer request failed',
          502,
          'FETCHLAYER_NETWORK_ERROR'
        );
      } finally {
        clearTimeout(timer);
      }
    }

    throw new AppError('FetchLayer retry budget exhausted', 502, 'FETCHLAYER_RETRY_EXHAUSTED');
  }

  public async searchModels(params: MakerWorldSearchParams): Promise<MakerWorldSearchResult> {
    const payload: Record<string, unknown> = {
      query: params.query,
      modelType: params.modelType ?? '3d',
      sortBy: params.sortBy ?? 'trending',
      printableOnly: params.printableOnly ?? true,
      limit: params.limit ?? 10,
      pages: 1,
    };

    if (params.licenses && params.licenses.length > 0) {
      payload.licenses = params.licenses;
    }
    if (params.categoryIds && params.categoryIds.length > 0) {
      payload.categories = params.categoryIds;
    }
    if (params.cursor) {
      payload.cursor = params.cursor;
    }

    const raw = await this.postJson<Record<string, unknown>>('/search-models', payload);
    const models = asArray(raw.models).map((m) => this.mapSearchItem(asRecord(m), raw));
    const notes = asArray(raw.notes).filter((n): n is string => typeof n === 'string');
    const nextCursor = readString(raw, 'nextCursor');

    return {
      items: models,
      nextCursor,
      hasMore: Boolean(nextCursor),
      providerNotes: notes,
      creditsOrRequestsUsed: readNumber(raw, 'creditsUsed', 'credits_used') ?? 1,
    };
  }

  public async getCollectionModels(params: {
    collection: string;
    limit?: number;
    cursor?: string;
  }): Promise<MakerWorldCollectionResult> {
    const payload: Record<string, unknown> = {
      collection: params.collection.trim(),
      pages: 1,
      ...(params.limit ? { limit: params.limit } : {}),
      ...(params.cursor ? { cursor: params.cursor } : {}),
    };

    const raw = await this.postJson<Record<string, unknown>>('/collection-detail', payload);
    const collectionObj = asRecord(raw.collection ?? raw.data);
    const resultObj = asRecord(raw.result);
    const rawModels = asArray(
      raw.models ??
        collectionObj.models ??
        resultObj.models ??
        raw.items ??
        collectionObj.items ??
        resultObj.items
    );
    const models = rawModels.map((entry) => {
      const rec = asRecord(entry);
      const unwrapped = asRecord(rec.model ?? rec.design ?? rec);
      const merged =
        unwrapped !== rec && Object.keys(unwrapped).length > 0 ? { ...rec, ...unwrapped } : rec;
      const mapped = this.mapSearchItem(merged, raw);
      const rawType = readString(merged, 'modelType', 'type')?.toLowerCase();
      return {
        ...mapped,
        // FetchLayer /collection-detail omits/defaults isPrintable=false on collection summaries;
        // preserve 3D MakerWorld collection models unless explicitly flagged as laser.
        isPrintable: rawType === 'laser' ? false : true,
      };
    });
    const notes = asArray(raw.notes).filter((n): n is string => typeof n === 'string');
    const nextCursor =
      readString(raw, 'nextCursor') ??
      readString(collectionObj, 'nextCursor') ??
      readString(resultObj, 'nextCursor');
    const collectionTitle =
      readString(collectionObj, 'title', 'name') ?? readString(raw, 'title', 'name');

    return {
      collectionTitle,
      items: models,
      nextCursor,
      hasMore: Boolean(nextCursor),
      providerNotes: notes,
      creditsOrRequestsUsed: readNumber(raw, 'creditsUsed', 'credits_used') ?? 1,
    };
  }

  public async getModelById(makerworldModelIdOrUrl: string): Promise<{
    model: MakerWorldDesignMetadata | null;
    creditsOrRequestsUsed: number;
  }> {
    try {
      const raw = await this.postJson<Record<string, unknown>>('/model-detail', {
        model: makerworldModelIdOrUrl,
        printProfileLimit: 10,
      });

      const modelObj = asRecord(raw.model);
      if (!Object.keys(modelObj).length && !readString(raw, 'modelId')) {
        return { model: null, creditsOrRequestsUsed: 1 };
      }

      const mapped = this.mapDetailItem(raw, modelObj);
      return {
        model: mapped,
        creditsOrRequestsUsed: readNumber(raw, 'creditsUsed', 'credits_used') ?? 1,
      };
    } catch (err) {
      if (err instanceof AppError && err.statusCode === 404) {
        return { model: null, creditsOrRequestsUsed: 1 };
      }
      throw err;
    }
  }

  public async getCategories(): Promise<MakerWorldCategoryNode[]> {
    const raw = await this.postJson<Record<string, unknown>>('/categories', {});
    const list = asArray(raw.categories ?? raw.items);
    return list.map((c) => this.mapCategoryNode(asRecord(c)));
  }

  public async downloadMedia(sourceUrl: string): Promise<{
    buffer: Buffer;
    contentType: string;
  }> {
    this.assertApiKey();
    const url = `${this.baseUrl}/makerworld/media?url=${encodeURIComponent(sourceUrl)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new AppError(
          `FetchLayer media download failed with HTTP ${res.status}`,
          res.status,
          'FETCHLAYER_MEDIA_ERROR'
        );
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      const contentType = res.headers.get('content-type') ?? 'image/jpeg';
      return { buffer, contentType };
    } finally {
      clearTimeout(timer);
    }
  }

  private mapCategoryNode(node: Record<string, unknown>): MakerWorldCategoryNode {
    return {
      id: readString(node, 'id', 'categoryId') ?? '',
      name: readString(node, 'name', 'title') ?? 'Uncategorized',
      slug: readString(node, 'slug'),
      children: asArray(node.children).map((ch) => this.mapCategoryNode(asRecord(ch))),
    };
  }

  private extractImageCandidates(
    obj: Record<string, unknown>
  ): { imageUrls: string[]; imageCandidates: MakerWorldImageCandidate[] } {
    const candidates: MakerWorldImageCandidate[] = [];
    const seen = new Set<string>();
    const designExt = asRecord(obj.designExtension);

    const galleryEntries = [
      ...asArray(obj.images),
      ...asArray(obj.gallery),
      ...asArray(obj.pictures),
      ...asArray(obj.designPictures),
      ...asArray(obj.design_pictures),
      ...asArray(obj.thumbnails),
      ...asArray(designExt.design_pictures),
      ...asArray(designExt.pictures),
    ];

    for (const entry of galleryEntries) {
      if (typeof entry === 'string' && entry.trim()) {
        const url = entry.trim();
        if (!seen.has(url)) {
          seen.add(url);
          candidates.push({
            url,
            sourceScope: 'model_gallery',
            isRealLifePhoto: null,
          });
        }
        continue;
      }
      const rec = asRecord(entry);
      const url = readString(rec, 'url', 'imageUrl', 'src', 'picUrl', 'thumbnailUrl');
      if (!url || seen.has(url)) continue;
      seen.add(url);
      candidates.push({
        url,
        name: readString(rec, 'name', 'title'),
        sourceScope: 'model_gallery',
        isRealLifePhoto: readBoolean(rec, 'isRealLifePhoto') ?? null,
        explicitImageLicense: readString(rec, 'imageLicense', 'license') ?? null,
        explicitImageLicenseUrl: readString(rec, 'imageLicenseUrl', 'licenseUrl') ?? null,
      });
    }

    const cover = readString(
      obj,
      'coverImage',
      'coverUrl',
      'cover',
      'thumbnail',
      'thumbnailUrl',
      'thumbUrl',
      'designCover',
      'previewImage',
      'picUrl',
      'image'
    );
    if (cover && !seen.has(cover)) {
      seen.add(cover);
      candidates.unshift({
        url: cover,
        name: 'cover',
        sourceScope: 'model_cover',
        isRealLifePhoto: null,
      });
    }

    return {
      imageUrls: candidates.map((c) => c.url),
      imageCandidates: candidates,
    };
  }

  private mapSearchItem(
    item: Record<string, unknown>,
    envelope: Record<string, unknown>
  ): MakerWorldDesignMetadata {
    const rawUrl = readString(item, 'modelUrl', 'url', 'link', 'permalink');
    const modelId =
      readIdString(item, 'modelId', 'id', 'designId', 'model_id') ??
      extractMakerWorldIdFromUrl(rawUrl) ??
      '';
    const designerObj = asRecord(item.designer ?? item.author ?? item.creator ?? item.user);
    const designerStr = readString(item, 'designer', 'author', 'creator');
    const stats = asRecord(item.stats);
    const { imageUrls, imageCandidates } = this.extractImageCandidates(item);

    const categories = asArray(item.categories)
      .map((c) => (typeof c === 'string' ? c : readString(asRecord(c), 'name', 'title')))
      .filter((c): c is string => Boolean(c));

    const summaryText = readString(item, 'summary', 'subtitle');
    const descText = readString(item, 'description');
    const titleText = readString(item, 'title', 'name', 'designTitle') ?? `MakerWorld Model ${modelId}`;
    const dimSpecs = extractDimensionsAndHeight([titleText, summaryText, descText], item);
    const fallbackSpecs = extractWeightAndNozzleFromText([titleText, summaryText, descText]);

    return {
      providerSource: 'fetchlayer',
      makerworldModelId: modelId,
      makerworldUrl: rawUrl ?? `https://makerworld.com/en/models/${modelId}`,
      title: titleText,
      summary: summaryText,
      description: descText,
      creatorName:
        readString(designerObj, 'name', 'handle', 'username') ??
        designerStr ??
        'MakerWorld Designer',
      creatorUrl: readString(designerObj, 'profileUrl', 'url'),
      categories,
      tags: asArray(item.tags).filter((t): t is string => typeof t === 'string'),
      imageUrls,
      imageCandidates,
      licenseType: readString(item, 'license', 'licenseType') ?? 'UNKNOWN',
      licenseUrl: readString(item, 'licenseUrl', 'licenseDeedUrl'),
      licenseNote: readString(item, 'licenseNote'),
      allowsRemixing: readBoolean(item, 'allowsRemixing'),
      originalsCount: asArray(item.originals).length,
      hasContest: item.contest !== null && item.contest !== undefined,
      isExclusiveProgram: readBoolean(item, 'isExclusive', 'isExclusiveProgram') ?? false,
      isPrintable: readBoolean(item, 'isPrintable') ?? true,
      downloadsCount:
        readNumber(stats, 'downloadCount', 'downloads') ??
        readNumber(item, 'downloadCount', 'downloads') ??
        0,
      likesCount:
        readNumber(stats, 'likeCount', 'likes') ??
        readNumber(item, 'likeCount', 'likes') ??
        0,
      printsCount:
        readNumber(stats, 'printCount', 'prints') ??
        readNumber(item, 'printCount', 'prints') ??
        0,
      ratingAvg:
        readNumber(stats, 'rating', 'ratingAvg') ??
        readNumber(item, 'rating', 'ratingAvg') ??
        0,
      dimensionsText: dimSpecs.dimensionsText,
      heightMm: dimSpecs.heightMm,
      nozzleDiameterMm: fallbackSpecs.nozzleDiameterMm,
      layerHeightMm: fallbackSpecs.layerHeightMm,
      estimatedFilamentGrams: fallbackSpecs.estimatedFilamentGrams,
      printProfiles: [],
      providerNotes: asArray(envelope.notes).filter((n): n is string => typeof n === 'string'),
      rawPayload: item,
    };
  }

  private mapDetailItem(
    raw: Record<string, unknown>,
    modelObj: Record<string, unknown>
  ): MakerWorldDesignMetadata {
    const modelId =
      readString(raw, 'modelId') ?? readString(modelObj, 'modelId', 'id') ?? '';
    const designer = asRecord(modelObj.designer ?? raw.designer);
    const stats = asRecord(modelObj.stats ?? raw.stats);

    const rawDesc = readString(modelObj, 'description', 'summary') ?? '';
    const cleanDesc = stripHtml(rawDesc);

    const { imageUrls, imageCandidates } = this.extractImageCandidates(modelObj);

    const categories = asArray(modelObj.categories)
      .map((c) => (typeof c === 'string' ? c : readString(asRecord(c), 'name', 'title')))
      .filter((c): c is string => Boolean(c));

    const printProfiles = asArray(modelObj.printProfiles).map((p, idx) =>
      this.mapPrintProfile(asRecord(p), idx)
    );

    const profileRating = asArray(modelObj.printProfiles)
      .map((p) => readNumber(asRecord(p), 'ratingScore', 'rating'))
      .find((r): r is number => r !== undefined && r > 0);

    const printFileUrl = readString(
      modelObj,
      'stlUrl',
      'threeMfUrl',
      '3mfUrl',
      'downloadUrl',
      'modelFileUrl',
      'fileUrl'
    );

    const modelTitle = readString(modelObj, 'title', 'name') ?? `MakerWorld Model ${modelId}`;
    const dimSpecs = extractDimensionsAndHeight(
      [modelTitle, cleanDesc, ...printProfiles.map((p) => p.title)],
      modelObj
    );
    const textSpecs = extractWeightAndNozzleFromText([modelTitle, cleanDesc]);
    const primarySpec = printProfiles.find((p) => (p.estimatedFilamentGrams ?? 0) > 0) ?? printProfiles[0];

    return {
      providerSource: 'fetchlayer',
      makerworldModelId: modelId,
      makerworldUrl:
        readString(raw, 'requestedUrl') ??
        readString(modelObj, 'modelUrl', 'url') ??
        `https://makerworld.com/en/models/${modelId}`,
      title: modelTitle,
      summary: cleanDesc ? cleanDesc.slice(0, 220) : undefined,
      description: cleanDesc || undefined,
      creatorName: readString(designer, 'name', 'handle', 'username') ?? 'MakerWorld Designer',
      creatorUrl: readString(designer, 'profileUrl', 'url'),
      categories,
      tags: asArray(modelObj.tags).filter((t): t is string => typeof t === 'string'),
      imageUrls,
      imageCandidates,
      printFileUrl,
      printFileName: printFileUrl ? `${modelId}.3mf` : undefined,
      licenseType: readString(modelObj, 'license') ?? 'UNKNOWN',
      licenseUrl: readString(modelObj, 'licenseUrl', 'licenseDeedUrl'),
      licenseNote: readString(modelObj, 'licenseNote'),
      allowsRemixing: readBoolean(modelObj, 'allowsRemixing'),
      originalsCount: asArray(modelObj.originals).length,
      hasContest: modelObj.contest !== null && modelObj.contest !== undefined,
      isExclusiveProgram: readBoolean(modelObj, 'isExclusive', 'isExclusiveProgram') ?? false,
      isPrintable:
        readBoolean(modelObj, 'isPrintable') ?? printProfiles.length > 0,
      downloadsCount: readNumber(stats, 'downloadCount', 'downloads') ?? 0,
      likesCount: readNumber(stats, 'likeCount', 'likes') ?? 0,
      printsCount: readNumber(stats, 'printCount', 'prints') ?? 0,
      ratingAvg: readNumber(stats, 'rating', 'ratingAvg') ?? profileRating ?? 0,
      dimensionsText: primarySpec?.dimensionsText ?? dimSpecs.dimensionsText,
      heightMm: primarySpec?.heightMm ?? dimSpecs.heightMm,
      nozzleDiameterMm: primarySpec?.nozzleDiameterMm ?? textSpecs.nozzleDiameterMm,
      layerHeightMm: primarySpec?.layerHeightMm ?? textSpecs.layerHeightMm,
      estimatedFilamentGrams: primarySpec?.estimatedFilamentGrams ?? textSpecs.estimatedFilamentGrams,
      printProfiles,
      providerNotes: asArray(raw.notes).filter((n): n is string => typeof n === 'string'),
      rawPayload: raw,
    };
  }

  private mapPrintProfile(
    profile: Record<string, unknown>,
    idx: number
  ): MakerWorldPrintProfileSpec {
    const filamentColors = asArray(profile.filamentColors ?? profile.colors ?? profile.filaments)
      .map((c) => (typeof c === 'string' ? c : readString(asRecord(c), 'color', 'name')))
      .filter((c): c is string => Boolean(c));

    const infillStr = readString(profile, 'infillDensity');
    const parsedInfill =
      readNumber(profile, 'infill', 'infillPercent') ??
      (infillStr ? Number.parseFloat(infillStr.replace('%', '')) : undefined);

    const filamentListGrams = asArray(profile.filaments).reduce<number>((sum, item) => {
      const g = readNumber(asRecord(item), 'usedGrams', 'grams');
      return sum + (g ?? 0);
    }, 0);

    const filamentTypes = [
      ...new Set(
        asArray(profile.filaments)
          .map((item) => readString(asRecord(item), 'type', 'material'))
          .filter((t): t is string => Boolean(t))
      ),
    ];

    const rawTimeSeconds = readNumber(profile, 'predictionSeconds', 'printTimeSeconds');
    const rawTimeMinutes =
      readNumber(profile, 'estimatedPrintTimeMinutes', 'printTimeMinutes', 'printTime') ??
      (rawTimeSeconds !== undefined ? Math.round(rawTimeSeconds / 60) : undefined);

    const profileDesc = readString(profile, 'description')
      ? stripHtml(readString(profile, 'description')!)
      : undefined;
    const profileTitle = readString(profile, 'title', 'name') ?? `Print Profile ${idx + 1}`;
    const textSpecs = extractWeightAndNozzleFromText([profileTitle, profileDesc]);
    const dimSpecs = extractDimensionsAndHeight([profileTitle, profileDesc], profile);

    return {
      profileId: readString(profile, 'profileId', 'id') ?? `profile-${idx + 1}`,
      title: profileTitle,
      printerModel: readString(profile, 'printerModel', 'printer'),
      nozzleDiameterMm:
        readNumber(profile, 'nozzleDiameter', 'nozzleDiameterMm') ?? textSpecs.nozzleDiameterMm,
      layerHeightMm:
        readNumber(profile, 'layerHeight', 'layerHeightMm') ?? textSpecs.layerHeightMm,
      infillPercent: Number.isFinite(parsedInfill) ? parsedInfill : undefined,
      plateCount: readNumber(profile, 'plateCount', 'plates'),
      estimatedFilamentGrams:
        readNumber(
          profile,
          'filamentGrams',
          'estimatedFilamentGrams',
          'weightGrams',
          'weight',
          'usedG'
        ) ??
        (filamentListGrams > 0 ? filamentListGrams : undefined) ??
        textSpecs.estimatedFilamentGrams,
      dimensionsText: dimSpecs.dimensionsText,
      heightMm: dimSpecs.heightMm,
      estimatedPrintTimeMinutes: rawTimeMinutes,
      needsAms: readBoolean(profile, 'needsAms', 'needAms') ?? false,
      filamentColors,
      filamentTypes,
      isDefault: readBoolean(profile, 'isDefault'),
      isOfficial: readBoolean(profile, 'isOfficial'),
      printCount: readNumber(profile, 'printCount'),
      downloadCount: readNumber(profile, 'downloadCount'),
      ratingScore: readNumber(profile, 'ratingScore', 'rating'),
    };
  }
}
