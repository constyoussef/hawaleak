import { optionsOf, type AttributeValue } from '../categories/attributes';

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
  district: string | null;
  offerings: string | null;
  menuItems?: { name: string; nameAr: string | null }[];
  /** The category's names, slug and keywords (`categoryWords`). */
  categoryWords: string[];
  /** Labels and keywords of the place's choice values (`attributeWords`). */
  attributeWords: string[];
}

/** What search reads from a category (M1.2: was TYPE_WORDS per PlaceType). */
export interface SearchableCategory {
  slug: string;
  nameAr: string;
  nameEn: string;
  pluralAr: string;
  pluralEn: string;
  keywords: string[];
}

export function categoryWords(c: SearchableCategory): string[] {
  return [c.slug, c.nameAr, c.nameEn, c.pluralAr, c.pluralEn, ...c.keywords];
}

/**
 * Words implied by a place's choice values: each chosen option's labels and
 * keywords (M1.2: was CUISINE_WORDS, so "بيتزا" still finds Italian
 * restaurants before staff fill in `offerings`). A stored value that isn't
 * an option (migrated free text) counts as itself. Inactive definitions and
 * non-choice types are skipped.
 */
export function attributeWords(
  defs: { key: string; type: string; active: boolean; options: unknown }[],
  attributes: Record<string, AttributeValue>,
): string[] {
  const out: string[] = [];
  for (const def of defs) {
    if (!def.active || (def.type !== 'CHOICE' && def.type !== 'MULTI_CHOICE')) continue;
    const raw = attributes[def.key];
    const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
    const options = optionsOf(def);
    for (const v of values) {
      const option = options.find((o) => o.value === v);
      if (option) out.push(option.labelAr, option.labelEn, ...(option.keywords ?? []));
      else out.push(v);
    }
  }
  return out;
}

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

/**
 * Request phrasing that carries no search signal ("عايز صيدلية", "فين دكتور",
 * "I need a pharmacy near me"). Dropped from the QUERY before matching, never
 * from place fields. None of these is a category or attribute keyword in the
 * seed data. Written in natural spelling; stored through `tokenize` so the
 * normalisation (ة/ه, أ/ا, ى/ي, article) matches what queries go through.
 */
const FILLER_SOURCE = [
  'عايز', 'عايزه', 'عاوز', 'عاوزه', 'عايزين', 'محتاج', 'محتاجه', 'محتاجين',
  'فين', 'وين', 'اين', 'ابغى', 'ابي', 'اريد', 'ممكن', 'لو', 'سمحت',
  'في', 'فى', 'عند', 'من', 'على', 'الى', 'اي', 'ايه', 'حد', 'يعرف', 'يوجد',
  'هل', 'فيه', 'قريب', 'قريبه', 'جنبي', 'حوالي', 'حواليا', 'حواليك',
  'دلوقتي', 'الان', 'النهارده', 'اقرب', 'كويس', 'كويسه', 'احسن',
  'i', 'want', 'need', 'where', 'is', 'a', 'an', 'the', 'near', 'me', 'nearby',
  'find', 'any', 'open', 'now',
];
export const SEARCH_FILLER_WORDS: ReadonlySet<string> = new Set(
  FILLER_SOURCE.flatMap(tokenize),
);

/** Query words without filler; if nothing is left, the original words. */
export function queryWordsOf(query: string): string[] {
  const words = tokenize(query);
  const kept = words.filter((w) => !SEARCH_FILLER_WORDS.has(w));
  return kept.length > 0 ? kept : words;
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

/**
 * pg_trgm-style similarity of two names, 0..1: the trigrams of every word
 * (padded per word, the way pg_trgm does) are pooled per name, then Jaccard.
 * Order-insensitive, spelling-tolerant, Arabic-aware (via `tokenize`). Used
 * for duplicate detection of owner-created drafts (P2.6).
 */
export function nameSimilarity(a: string, b: string): number {
  const pool = (name: string) => {
    const out = new Set<string>();
    for (const word of tokenize(name)) for (const t of trigrams(word)) out.add(t);
    return out;
  };
  const ta = pool(a);
  const tb = pool(b);
  if (!ta.size || !tb.size) return 0;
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
    category: words(...place.categoryWords),
    offering: words(
      ...place.attributeWords,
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
 * Filler words in the query ("عايز", "I need a … near me") are ignored.
 */
export function matchPlace(place: SearchablePlace, query: string): SearchMatch | null {
  const queryWords = queryWordsOf(query);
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
