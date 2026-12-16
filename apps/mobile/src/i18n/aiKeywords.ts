/**
 * Dev-only keywords the scripted AI prototype uses to pick a scenario
 * (already normalised: no diacritics, one alef, ya and ha). Never shipped to
 * users as text; lives here because the Arabic guard ignores src/i18n.
 */
export type KeywordScenario = 'openOnly' | 'nearest' | 'medicine' | 'paper' | 'nothing' | 'location'

export const ARABIC_KEYWORDS: Record<KeywordScenario, string[]> = {
  openOnly: ['فاتح'],
  nearest: ['اقرب'],
  medicine: ['دوا', 'بنادول', 'صيدلي'],
  paper: ['ورق', 'قلم', 'اقلام'],
  nothing: ['لابتوب', 'لاب توب', 'موبايل'],
  location: ['مكان'],
}

/** A keyword with a space matches as a phrase; a single word matches a token or its start. */
export const LATIN_KEYWORDS: Record<KeywordScenario, string[]> = {
  openOnly: ['open now'],
  nearest: ['nearest', 'closest'],
  medicine: ['panadol', 'medicine', 'pharmacy', 'dawa'],
  paper: ['paper', 'pen', 'pens', 'wara2', 'wara2a', 'alam'],
  nothing: ['laptop', 'laptob', 'phone'],
  location: [],
}

/** Lowercase, no diacritics, one alef, one ya, one ha: enough for keyword matching. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim()
}

/** Words of a normalised text (Latin letters, digits and Arabic letters). */
export const tokensOf = (norm: string): string[] => norm.split(/[^a-z0-9؀-ۿ]+/).filter(Boolean)
