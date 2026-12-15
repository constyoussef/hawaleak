import { Prisma } from '@prisma/client'

/**
 * Admin list search that ignores Arabic spelling variants (أحمد = احمد,
 * صيدلية = صيدليه). Done in SQL with `translate()` and `regexp_replace()`
 * on the column and the same folding on the query, so no migration or
 * extension is needed. The folding is the letter/diacritic part of
 * `normalizeText` in search.ts; admin-search.spec.ts keeps them in step.
 */
const DIACRITICS_AND_TATWEEL = /[ً-ٰٟۖ-ۭـ]/g;
/** Same-length pairs for SQL `translate()`: أ إ آ ٱ → ا, ة → ه, ى → ي, ؤ → و, ئ → ي. */
export const FOLD_FROM = 'أإآٱةىؤئ';
export const FOLD_TO = 'ااااهيوي';

/** Fold a search term the same way the SQL does the column. */
export function foldArabic(input: string): string {
  let out = input.toLowerCase().replace(DIACRITICS_AND_TATWEEL, '');
  for (let i = 0; i < FOLD_FROM.length; i++) out = out.split(FOLD_FROM[i]).join(FOLD_TO[i]);
  return out.trim();
}

const foldColumn = (column: Prisma.Sql) =>
  Prisma.sql`regexp_replace(translate(lower(${column}), ${FOLD_FROM}, ${FOLD_TO}), ${'[ً-ٰٟۖ-ۭـ]'}, '', 'g')`;

/**
 * SQL selecting the ids of places whose name or Arabic name contains the
 * folded term. Every value is a bound parameter; the term is never
 * concatenated. `position()` is a plain substring test, so `%` and `_` in
 * the term are literal.
 */
export function placeSearchIdsSql(search: string): Prisma.Sql | null {
  const term = foldArabic(search);
  if (!term) return null;
  return Prisma.sql`SELECT "id" FROM "Place"
    WHERE position(${term} in ${foldColumn(Prisma.sql`"name"`)}) > 0
       OR position(${term} in ${foldColumn(Prisma.sql`COALESCE("nameAr", '')`)}) > 0`;
}
