import { PlaceType } from '@prisma/client';

/**
 * Search v1 (docs/product/search.md): Arabic-aware matching done in code
 * over the pilot area's candidates — browse already loads and sorts them
 * in memory, and a few hundred places don't need pg_trgm yet. Pure: no I/O.
 */

/** How a place matched, strongest first. The client groups results by it. */
export type SearchMatch = 'name' | 'category' | 'offering' | 'district';

const MATCH_TIER: Record<SearchMatch, number> = {
  name: 0,
  category: 1,
  offering: 2,
  district: 3,
};

/** What search reads from a place. */
export interface SearchablePlace {
  name: string;
  nameAr: string | null;
  type: PlaceType;
  district: string | null;
  cuisineType: string | null;
  offerings: string | null;
  menuItems?: { name: string; nameAr: string | null }[];
}

/**
 * Words people use for each type, besides its name. Kept short and
 * Egyptian-colloquial; normalised before use.
 */
const TYPE_WORDS: Record<PlaceType, string[]> = {
  PHARMACY: ['صيدلية', 'صيدليات', 'اجزخانة', 'اجزاخانة', 'دوا', 'دواء', 'pharmacy', 'drugstore'],
  CLINIC: ['عيادة', 'عيادات', 'دكتور', 'دكاترة', 'طبيب', 'مركز طبي', 'clinic', 'doctor'],
  RESTAURANT: ['مطعم', 'مطاعم', 'اكل', 'أكل', 'restaurant', 'food'],
  CAFE: ['كافيه', 'كافيهات', 'قهوة', 'قهوه', 'مقهى', 'cafe', 'coffee'],
  BARBERSHOP: ['حلاق', 'حلاقة', 'كوافير', 'barber', 'barbershop'],
  GYM: ['جيم', 'نادي رياضي', 'جمانزيوم', 'gym', 'fitness'],
};

/**
 * Dishes implied by a stored cuisine value (the stored values are the
 * admin's OPTIONS.cuisineType), so "بيتزا" finds Italian restaurants before
 * staff fill in `offerings`.
 */
const CUISINE_WORDS: Record<string, string[]> = {
  'مصري': ['كشري', 'فول', 'طعمية', 'فلافل', 'محشي', 'egyptian', 'koshary'],
  'إيطالي': ['بيتزا', 'باستا', 'مكرونة', 'italian', 'pizza', 'pasta'],
  'أمريكي': ['برجر', 'بيرجر', 'فرايز', 'american', 'burger'],
  'آسيوي': ['سوشي', 'نودلز', 'صيني', 'asian', 'sushi', 'chinese'],
  'بحري': ['سمك', 'جمبري', 'سي فود', 'seafood', 'fish'],
  'مشويات': ['كباب', 'كفتة', 'فراخ مشوية', 'مشوي', 'grill', 'grills', 'kebab'],
  'مشكل': [],
};

const DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL = /\u0640/g;
const ARABIC_DIGITS = /[\u0660-\u0669]/g;

/**
 * Lowercase, unify Arabic letter forms (أ/إ/آ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي),
 * strip diacritics and tatweel, Arabic digits → Latin, punctuation → space.
 */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Drop the Arabic definite article from longer words: "الصيدليه" ≈ "صيدليه". */
const stripArticle = (w: string) => (w.length > 4 && w.startsWith('ال') ? w.slice(2) : w);

export function tokenize(input: string): string[] {
  return normalizeText(input).split(' ').filter(Boolean).map(stripArticle);
}

function trigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const out = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  return out;
}

/** pg_trgm-style similarity of two words, 0..1. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const ta = trigrams(a);
  const tb = trigrams(b);
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

/** Typo tolerance only for words long enough to carry a typo signal. */
const FUZZY_MIN_LENGTH = 4;
const FUZZY_THRESHOLD = 0.4;

/** One query word against a field's words: substring (prefix-friendly) or fuzzy. */
export function wordMatches(queryWord: string, fieldWords: string[]): boolean {
  return fieldWords.some(
    (w) =>
      w.includes(queryWord) ||
      (queryWord.length >= FUZZY_MIN_LENGTH &&
        w.length >= FUZZY_MIN_LENGTH &&
        similarity(queryWord, w) >= FUZZY_THRESHOLD),
  );
}

/** Pre-normalised words of every searchable field of one place, by match kind. */
function fieldsOf(place: SearchablePlace): Record<SearchMatch, string[]> {
  const words = (...parts: (string | null | undefined)[]) => parts.filter((p): p is string => !!p).flatMap(tokenize);
  return {
    name: words(place.name, place.nameAr),
    category: words(...TYPE_WORDS[place.type], place.type),
    offering: words(
      place.cuisineType,
      ...(place.cuisineType ? (CUISINE_WORDS[place.cuisineType] ?? []) : []),
      place.offerings,
      ...(place.menuItems ?? []).flatMap((m) => [m.name, m.nameAr]),
    ),
    district: words(place.district),
  };
}

/**
 * How a place matches the query, or null. Every query word must match
 * somewhere (any field); the place's match kind is the strongest field
 * that any word hit, so "صيدلية النور" is a name match for "Al Nour".
 */
export function matchPlace(place: SearchablePlace, query: string): SearchMatch | null {
  const queryWords = tokenize(query);
  if (queryWords.length === 0) return null;
  const fields = fieldsOf(place);
  const kinds = Object.keys(MATCH_TIER) as SearchMatch[];

  let best: SearchMatch | null = null;
  for (const qw of queryWords) {
    const hit = kinds.find((k) => wordMatches(qw, fields[k]));
    if (!hit) return null;
    if (best === null || MATCH_TIER[hit] < MATCH_TIER[best]) best = hit;
  }
  return best;
}

/** Sort key: lower is stronger. */
export const matchTier = (m: SearchMatch) => MATCH_TIER[m];
