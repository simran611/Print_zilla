export interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  spotlightLabel: string;
  spotlightTitle: string;
  to: string;
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'slide-1',
    image: '/images/hero-showcase.jpg',
    alt: 'Print Zilla curated 3D printed Voronoi lamp, obsidian dragon figurine, and ribbed spiral vase',
    spotlightLabel: 'Studio Spotlight',
    spotlightTitle: 'Voronoi Lamps, Figurines & Vases',
    to: '/product/aurelia-voronoi-table-lamp',
  },
  {
    id: 'slide-2',
    image: '/images/products/desk-organizer.jpg',
    alt: 'HexaGrid 3D printed matte charcoal black and metallic gold executive desk organizer',
    spotlightLabel: 'Workspace Edition',
    spotlightTitle: 'HexaGrid Executive Desk Organizers',
    to: '/product/obsidian-gold-hex-desk-organizer',
  },
  {
    id: 'slide-3',
    image: '/images/products/geometric-vase.jpg',
    alt: 'Ribbed white architectural vase with brushed gold accents on matching tray',
    spotlightLabel: 'Luxury Home Decor',
    spotlightTitle: 'Solstice Gold-Rim Spiral Vases',
    to: '/product/solstice-ribbed-spiral-vase',
  },
  {
    id: 'slide-4',
    image: '/images/products/miniature-knight.jpg',
    alt: 'Sovereign Vanguard 8K resin painted warrior knight miniature',
    spotlightLabel: 'Collector Bestseller',
    spotlightTitle: '8K Resin Collector Miniatures',
    to: '/product/sovereign-knight-8k-miniature',
  },
];
