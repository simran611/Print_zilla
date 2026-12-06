import { describe, expect, it, vi } from 'vitest';
import { SketchfabCatalogProvider } from '../src/integrations/sketchfab/sketchfab.provider.js';

describe('SketchfabCatalogProvider', () => {
  it('maps open-licensed downloadable Sketchfab models cleanly', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        cursors: { next: 'cursor-24' },
        results: [
          {
            uid: 'abc123def456',
            name: 'Voronoi Desk Pen Holder',
            description: 'Printable geometric holder.',
            viewerUrl: 'https://sketchfab.com/3d-models/voronoi-desk-pen-holder-abc123def456',
            isDownloadable: true,
            isAgeRestricted: false,
            likeCount: 88,
            viewCount: 1500,
            license: { label: 'CC Attribution' },
            user: {
              displayName: 'Studio3D',
              profileUrl: 'https://sketchfab.com/Studio3D',
            },
            categories: [{ name: 'Furniture & Home' }],
            tags: [{ name: 'organizer' }, { name: 'desk' }],
            thumbnails: {
              images: [
                { width: 256, height: 144, url: 'https://media.sketchfab.com/models/a/small.jpeg' },
                { width: 1024, height: 576, url: 'https://media.sketchfab.com/models/a/1024.jpeg' },
              ],
            },
          },
        ],
      }),
    }) as unknown as typeof fetch;

    const provider = new SketchfabCatalogProvider({ fetchImpl: mockFetch });
    const res = await provider.searchModels({ query: 'desk organizer', limit: 10 });

    expect(res.items).toHaveLength(1);
    expect(res.nextCursor).toBe('cursor-24');
    expect(res.hasMore).toBe(true);
    expect(res.items[0]).toMatchObject({
      providerSource: 'sketchfab',
      makerworldModelId: 'sf-abc123def456',
      title: 'Voronoi Desk Pen Holder',
      licenseType: 'CC BY 4.0',
      imageUrls: ['https://media.sketchfab.com/models/a/1024.jpeg'],
      creatorName: 'Studio3D',
    });
  });
});
