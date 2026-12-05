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
});
