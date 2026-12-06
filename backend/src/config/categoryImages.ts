export const CATEGORY_IMAGES_BY_SLUG: Record<string, string> = {
  figurines: '/images/products/dragon-figurine.jpg',
  'anime-figures': '/images/products/dragon-figurine.jpg',
  'lamps-lighting': '/images/products/voronoi-lamp.jpg',
  portraits: '/images/products/lithophane-portrait.jpg',
  miniatures: '/images/products/miniature-knight.jpg',
  'home-decor': '/images/products/geometric-vase.jpg',
  keychains: '/images/products/dragon-keychain.jpg',
  'desk-accessories': '/images/products/desk-organizer.jpg',
  toys: '/images/products/kinetic-cube.jpg',
  animals: '/images/products/articulated-wolf.jpg',
  'couple-gifts': '/images/products/couple-sculpture.jpg',
  'personalized-gifts': '/images/products/monogram-frame.jpg',
  architectural: '/images/products/architectural-model.jpg',
};

export function resolveCategoryImage(slug: string, dbImageUrl?: string | null): string {
  if (dbImageUrl && dbImageUrl.trim()) {
    return dbImageUrl;
  }
  return CATEGORY_IMAGES_BY_SLUG[slug] ?? '/images/hero-showcase.jpg';
}
