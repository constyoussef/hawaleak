import { USAGE_SEARCH_MAX_LENGTH } from '@hawaleak/types'
import { normalizeText } from '../places/search'

/** Arabic-Indic and Persian digits to Latin (NFKC already handles full-width ones). */
const EASTERN_DIGITS = /[٠-٩۰-۹]/g

/**
 * Any run of 6 or more digits, even when spaces split it ("010 1234 5678"):
 * a phone number, an ID or a card number is not a search term (ADR-049).
 */
const LONG_DIGITS = /\d(?: ?\d){5,}/g

/**
 * What a search is stored as: normalized words (lowercase, Arabic letter
 * forms unified, punctuation to spaces), digits made Latin, long digit runs
 * removed, cut to 60 characters. An empty result means "store nothing".
 */
export function searchWords(query: string): string {
  const latin = query
    .normalize('NFKC')
    .replace(EASTERN_DIGITS, (d) => String(d.charCodeAt(0) & 0xf))
  return normalizeText(latin)
    .replace(LONG_DIGITS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, USAGE_SEARCH_MAX_LENGTH)
    .trim()
}
