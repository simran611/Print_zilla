import type { Prisma } from '@prisma/client';

const THEME_CLUSTERS: Record<string, string[]> = {
  marvel: [
    'marvel',
    'avengers',
    'iron man',
    'spider-man',
    'spiderman',
    'spider',
    'deadpool',
    'venom',
    'thor',
    'loki',
    'hulk',
    'doom',
    'captain america',
    'wolverine',
    'moon knight',
    'black panther',
    'magneto',
    'cyclops',
    'gambit',
    'scarlet witch',
    'thanos',
    'war machine',
    'ant-man',
    'star-lord',
    'nick fury',
    'winter soldier',
    'doctor strange',
  ],
  dc: ['batman', 'joker', 'batarang', 'batmobile', 'flash', 'superman', 'gotham'],
  anime: [
    'anime',
    'goku',
    'vegeta',
    'gohan',
    'broly',
    'shenron',
    'dragon ball',
    'dbz',
    'naruto',
    'sasuke',
    'itachi',
    'madara',
    'gaara',
    'luffy',
    'zoro',
    'one piece',
    'gojo',
    'toji',
    'jujutsu',
    'eren',
    'attack on titan',
    'demon slayer',
    'akaza',
    'chainsaw man',
    'denji',
    'bleach',
    'zaraki',
    'black clover',
    'asta',
    'liebe',
    'solo leveling',
    'igris',
    'baki',
  ],
  lamp: ['lamp', 'lamps', 'lantern', 'lampara', 'lámpara', 'lightbox', 'light box', 'lithophane'],
  keychain: ['keychain', 'keyring', 'key chain', 'key ring'],
  controller: ['controller', 'ps5', 'ps4', 'xbox', 'dualsense', 'joystick'],
  vehicle: [
    'porsche',
    'bmw',
    'nissan',
    'skyline',
    'supra',
    'lamborghini',
    'ferrari',
    'mustang',
    'civic',
    'rx-7',
    'mercedes',
    'alfa romeo',
    'volkswagen',
    'yamaha',
    'kawasaki',
    'motorcycle',
  ],
  spiritual: [
    'shiva',
    'mahadev',
    'adiyogi',
    'ganesha',
    'krishna',
    'radhey',
    'ram',
    'hanuman',
    'buddha',
    'durga',
    'balaji',
    'venkateswara',
    'trishul',
  ],
  gaming: ['gta', 'lucia', 'jason', 'kratos', 'master chief', 'hollow knight', 'sekiro', 'tomb raider', 'lara', 'assassin', 'jinx'],
  action_figure: ['action figure', 'figurine', 'statue', 'bust', 'collectible'],
};

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'ams',
  'print',
  'printed',
  'model',
  'edition',
  'scale',
  'file',
  'stl',
  '3mf',
  'high',
  'detail',
  'detailed',
  'ultra',
  'mini',
  'stand',
  'holder',
  'wall',
  'desk',
  'decor',
  'custom',
  'set',
  'pack',
]);

export interface SimilarityProfile {
  themes: string[];
  matchedKeywords: string[];
  titleTokens: string[];
}

export function extractSimilarityProfile(product: {
  name: string;
  tags: string[];
  categorySlug: string;
}): SimilarityProfile {
  const combined = `${product.name} ${product.tags.join(' ')}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  const themes: string[] = [];
  const matchedKeywords = new Set<string>();

  for (const [theme, keywords] of Object.entries(THEME_CLUSTERS)) {
    let themeMatched = false;
    for (const kw of keywords) {
      if (combined.includes(kw)) {
        matchedKeywords.add(kw);
        themeMatched = true;
      }
    }
    if (themeMatched) {
      themes.push(theme);
    }
  }

  if (product.categorySlug === 'lamps-lighting' && !themes.includes('lamp')) {
    themes.push('lamp');
  }
  if (product.categorySlug === 'keychains' && !themes.includes('keychain')) {
    themes.push('keychain');
  }
  if (
    (product.categorySlug === 'anime-figures' || product.categorySlug === 'figurines') &&
    !themes.includes('action_figure')
  ) {
    themes.push('action_figure');
  }

  const rawTokens = product.name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOPWORDS.has(tok));

  const titleTokens = [...new Set(rawTokens)].slice(0, 6);

  return {
    themes,
    matchedKeywords: [...matchedKeywords].slice(0, 10),
    titleTokens,
  };
}

export function buildSimilarityKeywordWhere(
  profile: SimilarityProfile
): Prisma.ProductWhereInput | null {
  const searchTerms = [...new Set([...profile.matchedKeywords, ...profile.titleTokens])].slice(0, 10);
  if (searchTerms.length === 0) return null;

  return {
    OR: searchTerms.map((term) => ({
      name: { contains: term, mode: 'insensitive' as const },
    })),
  };
}

export function rankSimilarCandidates<
  T extends {
    id: string;
    name: string;
    tags: string[];
    externalPrintsCount: number;
    category: { slug: string };
  },
>(
  anchor: {
    id: string;
    name: string;
    tags: string[];
    category: { slug: string };
  },
  candidates: T[]
): T[] {
  const anchorProfile = extractSimilarityProfile({
    name: anchor.name,
    tags: anchor.tags,
    categorySlug: anchor.category.slug,
  });
  const anchorIsLamp = anchorProfile.themes.includes('lamp');
  const anchorIsKeychain = anchorProfile.themes.includes('keychain');
  const anchorThemeSet = new Set(anchorProfile.themes);
  const anchorTokenSet = new Set(anchorProfile.titleTokens);
  const anchorKeywordSet = new Set(anchorProfile.matchedKeywords);

  const unique = new Map<string, T>();
  for (const c of candidates) {
    if (c.id !== anchor.id && !unique.has(c.id)) {
      unique.set(c.id, c);
    }
  }

  const scored = [...unique.values()].map((candidate) => {
    const candProfile = extractSimilarityProfile({
      name: candidate.name,
      tags: candidate.tags,
      categorySlug: candidate.category.slug,
    });
    let score = 0;

    if (candidate.category.slug === anchor.category.slug) {
      score += 150;
    }

    for (const theme of candProfile.themes) {
      if (anchorThemeSet.has(theme)) {
        score += theme === 'action_figure' ? 180 : 420;
      }
    }

    for (const kw of candProfile.matchedKeywords) {
      if (anchorKeywordSet.has(kw)) {
        score += 240;
      }
    }

    for (const tok of candProfile.titleTokens) {
      if (anchorTokenSet.has(tok)) {
        score += 130;
      }
    }

    if (anchorIsLamp && !candProfile.themes.includes('lamp')) {
      score -= 350;
    }
    if (anchorIsKeychain && !candProfile.themes.includes('keychain')) {
      score -= 350;
    }
    if (
      anchorThemeSet.has('marvel') &&
      candProfile.themes.includes('anime') &&
      !candProfile.themes.includes('marvel')
    ) {
      score -= 220;
    }
    if (
      anchorThemeSet.has('anime') &&
      candProfile.themes.includes('marvel') &&
      !candProfile.themes.includes('anime')
    ) {
      score -= 220;
    }

    score += Math.min(60, Math.round((candidate.externalPrintsCount || 0) / 30));

    return { candidate, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.candidate);
}
