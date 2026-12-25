import MiniSearch from 'minisearch';
import type { WardrobeItem, PerfumeItem } from '../types/wardrobe';

const SYNONYM_MAP: Record<string, string[]> = {
  abends: ['Date Night', 'Event', 'Geburtstag', 'Schwarz', 'Satin', 'Rückenbetont'],
  büro: ['Arbeit', 'Blazer', 'Seidenbluse', 'Tailored'],
  goldkette: ['Halsketten', 'Gold', 'Gelbgold', 'Gliederkette'],
  ohrringe: ['Creolen', 'Gold', 'Ohrringe'],
  warm: ['Wollmantel', 'Kaschmir', 'Winter', 'Herbst'],
  kleid: ['Kleider', 'Midi-Kleid', 'Slipdress'],
  schuhe: ['Stiefeletten', 'Loafer', 'Wide Fit'],
};

function expandQuery(raw: string): string {
  const lower = raw.toLowerCase().trim();
  const extra: string[] = [];
  for (const [key, terms] of Object.entries(SYNONYM_MAP)) {
    if (lower.includes(key)) {
      extra.push(...terms);
    }
  }
  return extra.length > 0 ? `${raw} ${extra.join(' ')}` : raw;
}

export function searchWardrobeItems(items: WardrobeItem[], query: string): WardrobeItem[] {
  const trimmed = query.trim();
  if (!trimmed) return items;

  const miniSearch = new MiniSearch<WardrobeItem>({
    fields: [
      'name',
      'brand',
      'category',
      'colorName',
      'material',
      'metalStyle',
      'cutText',
      'occasionText',
      'seasonText',
    ],
    storeFields: ['id'],
    searchOptions: {
      prefix: true,
      fuzzy: 0.25,
      combineWith: 'OR',
    },
  });

  miniSearch.addAll(
    items.map((item) => ({
      ...item,
      cutText: item.cutTags.join(' '),
      occasionText: item.occasions.join(' '),
      seasonText: item.seasons.join(' '),
    }))
  );

  const results = miniSearch.search(expandQuery(trimmed));
  const resultIds = new Set(results.map((r) => r.id as string));

  return items.filter((item) => resultIds.has(item.id));
}

export function searchPerfumes(perfumes: PerfumeItem[], query: string): PerfumeItem[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return perfumes;

  return perfumes.filter((p) => {
    const haystack = [
      p.name,
      p.brand,
      p.family,
      ...p.topNotes,
      ...p.heartNotes,
      ...p.baseNotes,
      ...p.occasions,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });
}
