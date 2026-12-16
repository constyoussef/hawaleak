import type { LocaleCode } from '@hawaleak/i18n'
import type { MyBusiness } from '@hawaleak/types'
import { getBusinessAccount } from '@/i18n/businessAccount'
import { ltr } from '@/lib/appVersion'
import { useLanguageStore } from '@/store/useLanguageStore'

const arAccount = getBusinessAccount('ar')

/** Compatibility facade backed by `@hawaleak/i18n` (`src/i18n/businessAccount.ts`). */
export const ACCOUNT_TEXT = arAccount.text

/** Same support number and pages as the consumer app's account tab. */
export const SUPPORT_WHATSAPP = '201555822172'
export const PRIVACY_URL = 'https://hawaleak.com/ar/privacy'
export const ABOUT_URL = 'https://hawaleak.com/ar/about'
export const supportWhatsappUrl = (): string => `https://wa.me/${SUPPORT_WHATSAPP}`

/** Business category slugs the API sends, in Arabic. An unknown slug shows no row. */
export const CATEGORY_AR: Record<string, string> = { ...arAccount.categories }

export const categoryLabel = (
  slug: string,
  locale: LocaleCode = useLanguageStore.getState().language,
): string | null => {
  const cats = getBusinessAccount(locale).categories as Record<string, string>
  return cats[slug] ?? null
}

/** The owner's phone, kept left-to-right inside the Arabic line. */
export const phoneLabel = (
  phone: string | null | undefined,
  locale: LocaleCode = useLanguageStore.getState().language,
): string => (phone ? (locale === 'ar' ? ltr(phone) : phone) : getBusinessAccount(locale).text.noPhone)

export type StateTone = 'good' | 'warn' | 'neutral'
export interface BusinessState {
  label: string
  tone: StateTone
  /** A sentence the officer or platform left for the owner (more info, rejection reason). */
  detail?: string
}

/**
 * Where the business stands, from what the API sent: the registration review
 * of a draft first, then the business status and its verification.
 */
export function businessState(
  m: MyBusiness,
  locale: LocaleCode = useLanguageStore.getState().language,
): BusinessState {
  const st = getBusinessAccount(locale).businessState
  const b = m.business
  const reg = b.registration
  if (reg) {
    switch (reg.state) {
      case 'UNDER_REVIEW':
        return { label: st.underReview, tone: 'neutral' }
      case 'MORE_INFO_REQUIRED':
        return { label: st.moreInfoRequired, tone: 'warn', ...(reg.infoRequest ? { detail: reg.infoRequest } : {}) }
      case 'REJECTED':
        return { label: st.rejected, tone: 'warn', ...(reg.reason ? { detail: reg.reason } : {}) }
      case 'DRAFT':
        return { label: st.draftRegistration, tone: 'neutral' }
    }
  }
  if (b.status === 'ARCHIVED') return { label: st.archived, tone: 'neutral' }
  if (b.status === 'SUSPENDED') return { label: st.suspended, tone: 'warn' }
  if (b.status === 'DRAFT') return { label: st.draft, tone: 'neutral' }
  switch (b.verification) {
    case 'VERIFIED':
      return { label: st.verified, tone: 'good' }
    case 'PENDING':
      return { label: st.verificationPending, tone: 'neutral' }
    case 'REJECTED':
      return { label: st.verificationRejected, tone: 'warn' }
    default:
      return { label: st.unverified, tone: 'neutral' }
  }
}
