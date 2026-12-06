import type { Category } from '@prisma/client';

export function resolveStoreCategory(
  sourceCategories: string[],
  tags: string[],
  title: string,
  storeCategories: Category[]
): Category {
  const combinedText = `${title} ${sourceCategories.join(' ')} ${tags.join(' ')}`.toLowerCase();

  // Prioritize Anime & Action Figures into 'anime-figures' (falling back to 'figurines')
  const animeAndActionKeywords = [
    'action figure',
    'articulated figure',
    'dummy 13',
    'lucky 13',
    'mecha',
    'gundam',
    'anime',
    'manga',
    'chibi',
    'death note',
    'ryuk',
    'black clover',
    'asta',
    'naruto',
    'sasuke',
    'kakashi',
    'one piece',
    'luffy',
    'zoro',
    'dragon ball',
    'goku',
    'vegeta',
    'jujutsu',
    'gojo',
    'sukuna',
    'demon slayer',
    'tanjiro',
    'nezuko',
    'attack on titan',
    'chainsaw man',
    'solo leveling',
    'bleach',
    'ichigo',
    'hunter x hunter',
    'spy x family',
    'evangelion',
    'pokemon',
    'pikachu',
    'superhero',
    'samurai',
    'collectible figure',
  ];
  const isSinglePieceHardwareFalsePositive =
    combinedText.includes('in one piece') ||
    combinedText.includes('printed in one') ||
    combinedText.includes('print in one') ||
    combinedText.includes('compliant mechanism') ||
    combinedText.includes('excavator') ||
    combinedText.includes('tractor') ||
    combinedText.includes('submerged era');

  if (
    !isSinglePieceHardwareFalsePositive &&
    animeAndActionKeywords.some((kw) => combinedText.includes(kw))
  ) {
    const animeCat = storeCategories.find((c) => c.slug === 'anime-figures');
    if (animeCat) return animeCat;
    const figurinesCat = storeCategories.find((c) => c.slug === 'figurines');
    if (figurinesCat) return figurinesCat;
  }

  const figurineKeywords = ['figurine', 'statue', 'bust', 'sculpture'];
  if (figurineKeywords.some((kw) => combinedText.includes(kw))) {
    const figurinesCat = storeCategories.find((c) => c.slug === 'figurines');
    if (figurinesCat) return figurinesCat;
  }

  const tokens = [
    ...sourceCategories,
    ...tags,
    ...title.split(/\s+/),
  ]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  // 1. Exact/substring match against Category.makerworldCategoryMap
  for (const cat of storeCategories) {
    const mapped = cat.makerworldCategoryMap.map((m) => m.toLowerCase());
    for (const token of tokens) {
      if (mapped.some((m) => token === m || token.includes(m) || m.includes(token))) {
        return cat;
      }
    }
  }

  // 2. Match against Print Zilla category slug or name
  for (const cat of storeCategories) {
    const catName = cat.name.toLowerCase();
    if (tokens.some((t) => catName.includes(t) || cat.slug.includes(t))) {
      return cat;
    }
  }

  // 3. Fallback to 'architectural' ("More & Custom") or first active category
  return (
    storeCategories.find((c) => c.slug === 'architectural') ??
    storeCategories[0]
  );
}
