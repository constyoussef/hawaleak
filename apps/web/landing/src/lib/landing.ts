import ar from '../../messages/ar.json'
import en from '../../messages/en.json'

export const LOCALES = ['ar', 'en'] as const
export type Locale = (typeof LOCALES)[number]

export type LandingMessages = typeof ar.landing

// Read directly (like the privacy page): the next-intl plugin is not picked
// up under Turbopack in dev. Typing en as LandingMessages keeps both files in step.
const MESSAGES: Record<Locale, LandingMessages> = {
  ar: ar.landing,
  en: en.landing,
}

export const isLocale = (v: string): v is Locale =>
  (LOCALES as readonly string[]).includes(v)

export function landingMessages(locale: Locale): LandingMessages {
  return MESSAGES[locale]
}

/** Where "join the beta" goes (TestFlight / group link). Unset: the page explains the invite-only beta instead. */
export const BETA_URL = process.env.NEXT_PUBLIC_BETA_URL || null

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://hawaleak.com'
