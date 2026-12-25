import { describe, expect, it, vi } from 'vitest';
import { FetchLayerMakerWorldProvider } from '../src/integrations/makerworld/fetchlayer.provider.js';

describe('FetchLayerMakerWorldProvider', () => {
  it('throws a clear error when FETCHLAYER_API_KEY is missing', async () => {
    const provider = new FetchLayerMakerWorldProvider({ apiKey: '' });
    await expect(provider.searchModels({ query: 'vase' })).rejects.toThrow(
      /FETCHLAYER_API_KEY is not configured/i
    );
  });

  it('calls POST /makerworld/search-models with Bearer auth and maps results', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          models: [
            {
              modelId: '412809',
              title: 'Spiral Voronoi Desk Organizer',
              modelUrl: 'https://makerworld.com/en/models/412809',
              license: 'CC0',
              isPrintable: true,
              isExclusive: false,
              tags: ['desk', 'organizer'],
              designer: { name: 'StudioMaker', profileUrl: 'https://makerworld.com/en/@StudioMaker' },
              stats: { downloadCount: 1500, likeCount: 320, printCount: 84, rating: 4.9 },
              coverImage: 'https://makerworld.bblmw.com/example/cover.png',
            },
          ],
          nextCursor: 'cursor-page-2',
          notes: [],
          creditsUsed: 1,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const provider = new FetchLayerMakerWorldProvider({
      apiKey: 'ss-test-key',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await provider.searchModels({
      query: 'desk organizer',
      licenses: ['CC0', 'BY'],
      limit: 5,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('https://api.fetchlayer.dev/makerworld/search-models');
    expect((calledInit.headers as Record<string, string>).Authorization).toBe('Bearer ss-test-key');

    expect(result.items).toHaveLength(1);
    expect(result.items[0].makerworldModelId).toBe('412809');
    expect(result.items[0].licenseType).toBe('CC0');
    expect(result.nextCursor).toBe('cursor-page-2');
    expect(result.hasMore).toBe(true);
  });

  it('maps /model-detail print profiles, filament grams, print time, and strips HTML', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          modelId: '412809',
          requestedUrl: 'https://makerworld.com/en/models/412809',
          notes: [],
          model: {
            title: 'Spiral Voronoi Desk Organizer',
            description: '<p>Clean architectural <strong>desk caddy</strong>.</p>',
            license: 'BY',
            allowsRemixing: true,
            categories: [{ id: '10', name: 'Office' }],
            images: [{ url: 'https://makerworld.bblmw.com/example/gallery1.jpg' }],
            printProfiles: [
              {
                id: 'prof-1',
                title: '0.2mm Standard',
                printerModel: 'Bambu Lab P1S',
                nozzleDiameter: 0.4,
                layerHeight: 0.2,
                filamentGrams: 112.5,
                printTimeMinutes: 195,
                needsAms: false,
              },
            ],
            stats: { downloadCount: 1500, likeCount: 320, printCount: 84 },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const provider = new FetchLayerMakerWorldProvider({
      apiKey: 'ss-test-key',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const { model } = await provider.getModelById('412809');
    expect(model).not.toBeNull();
    expect(model?.description).toBe('Clean architectural desk caddy.');
    expect(model?.printProfiles[0].estimatedFilamentGrams).toBe(112.5);
    expect(model?.printProfiles[0].estimatedPrintTimeMinutes).toBe(195);
    expect(model?.allowsRemixing).toBe(true);
  });

  it('retries once on 429 rate-limit and succeeds when retry passes', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'rate limit', code: 'quota_exceeded', retryable: true }), {
          status: 429,
          headers: { 'retry-after': '0' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ categories: [{ id: '1', name: 'Art' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

    const provider = new FetchLayerMakerWorldProvider({
      apiKey: 'ss-test-key',
      maxRetries: 1,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const cats = await provider.getCategories();
    expect(cats).toHaveLength(1);
    expect(cats[0].name).toBe('Art');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('calls POST /makerworld/collection-detail and maps public collection models', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          collection: {
            title: 'My Best Anime Figures',
          },
          models: [
            {
              modelId: '991234',
              title: 'Gear 5 Luffy Collector Statue',
              modelUrl: 'https://makerworld.com/en/models/991234',
              license: 'Standard Digital File License',
              isPrintable: true,
              tags: ['luffy', 'anime'],
              designer: { name: 'MasterMaker' },
              stats: { downloadCount: 4000, likeCount: 950, printCount: 220, rating: 4.9 },
              coverImage: 'https://makerworld.bblmw.com/example/luffy.png',
            },
          ],
          nextCursor: 'page-2',
          creditsUsed: 1,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const provider = new FetchLayerMakerWorldProvider({
      apiKey: 'ss-test-key',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await provider.getCollectionModels({
      collection: 'https://makerworld.com/en/collections/12345-anime',
      limit: 15,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('https://api.fetchlayer.dev/makerworld/collection-detail');
    expect(JSON.parse(String(calledInit.body))).toMatchObject({
      collection: 'https://makerworld.com/en/collections/12345-anime',
      limit: 15,
      pages: 1,
    });
    expect(result.collectionTitle).toBe('My Best Anime Figures');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].makerworldModelId).toBe('991234');
    expect(result.nextCursor).toBe('page-2');
    expect(result.creditsOrRequestsUsed).toBe(1);
  });

  it('handles numeric ids, URL-derived modelIds, string designers, and top-level stats in collection-detail', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          collection: { name: 'Studio Picks' },
          models: [
            {
              id: 775544,
              name: 'Cyberpunk Katana Stand',
              url: 'https://makerworld.com/en/models/775544-cyberpunk-katana-stand',
              license: 'CC0',
              designer: 'KojiMakes',
              isPrintable: false,
              downloads: 1200,
              prints: 310,
              coverUrl: 'https://makerworld.bblmw.com/example/katana.png',
            },
          ],
          nextCursor: null,
          creditsUsed: 1,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const provider = new FetchLayerMakerWorldProvider({
      apiKey: 'ss-test-key',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const result = await provider.getCollectionModels({ collection: '123456' });
    expect(result.collectionTitle).toBe('Studio Picks');
    expect(result.items[0]).toMatchObject({
      makerworldModelId: '775544',
      title: 'Cyberpunk Katana Stand',
      creatorName: 'KojiMakes',
      isPrintable: true,
      downloadsCount: 1200,
      printsCount: 310,
      imageUrls: ['https://makerworld.bblmw.com/example/katana.png'],
    });
  });
});
