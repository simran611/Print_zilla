import type { Category } from '@prisma/client';

export function resolveStoreCategory(
  sourceCategories: string[],
  tags: string[],
  title: string,
  storeCategories: Category[]
): Category {
  const combinedText = `${title} ${sourceCategories.join(' ')} ${tags.join(' ')}`.toLowerCase();

  // Prioritize Anime & Marvel Action Figures / Collector Statues into 'anime-figures' (falling back to 'figurines')
  const animeAndActionKeywords = [
    'action figure',
    'articulated figure',
    'collector statue',
    'display figure',
    'realistic statue',
    'superhero',
    'marvel',
    'avengers',
    'iron man',
    'ironman',
    'spider-man',
    'spiderman',
    'thor',
    'doctor doom',
    'dr doom',
    'dr. doom',
    'doctor octopus',
    'doc ock',
    'captain america',
    'black panther',
    'deadpool',
    'venom',
    'wolverine',
    'hulk',
    'thanos',
    'moon knight',
    'magneto',
    'scarlet witch',
    'loki',
    'batman',
    'joker',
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
    'itachi',
    'madara',
    'one piece',
    'luffy',
    'zoro',
    'dragon ball',
    'goku',
    'vegeta',
    'gohan',
    'broly',
    'jujutsu',
    'gojo',
    'toji',
    'sukuna',
    'demon slayer',
    'tanjiro',
    'nezuko',
    'akaza',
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
    'samurai',
    'collectible figure',
    'superman',
    'the flash',
    'flash figurine',
    'daredevil',
    'silver surfer',
    'ultron',
    'mysterio',
    'black widow',
    'omni man',
    'omni-man',
    'spawn',
    'tmnt',
    'teenage mutant ninja turtles',
    'donatello',
    'leonardo',
    'michelangelo',
    'raphael',
    'master splinter',
    'shredder',
    'darth vader',
    'stormtrooper',
    'mandalorian',
    'grogu',
    'chewbacca',
    'kylo ren',
    'star wars',
    'master chief',
    'halo',
    'cloud strife',
    'ff7',
    'frieren',
    'batou',
    'ghost in the shell',
    'kenshiro',
    'hokuto no ken',
    'fist of the north star',
    'igris',
    'denji',
    'ken masters',
    'street fighter',
    'bulma',
    'sanemi',
    'mitsuri',
    'todoroki',
    'dabi',
    'gyomei',
    'shinobu',
    'giyu',
    'tengen',
    'izuku midoriya',
    'deku',
    'eren yeager',
    'kokushibo',
    'toge inumaki',
    'demogorgon',
    'stranger things',
    'optimus prime',
    'megatron',
    'buzz lightyear',
    'super mario',
    'lara croft',
    'lara craft',
    'tomb raider',
    'nathan drake',
    'uncharted',
    'springbonnie',
    'tommy shelby',
    'hannibal',
    'ledge sitter',
    'edge sitter',
    'mafex',
    'diorama miniature',
    'diorama miniatures',
    'wonder woman',
    'cyborg',
    'nightwing',
    'capitan america',
    'dc -',
    'joker dc',
    'charizard',
    'kenpachi',
    'zaraki',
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
