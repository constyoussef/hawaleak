import type { LocaleCode } from '@hawaleak/i18n'
import type { MyBusiness } from '@hawaleak/types'
import { getProfile } from '@/i18n/profile'
import { logout } from '@/lib/auth'
import { loadBusinesses } from '@/lib/businessData'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useSessionStore } from '@/store/useSessionStore'

/** Arabic profile strings, kept for tests; screens use `profileText(locale)`. */
export const PROFILE_TEXT = getProfile('ar').text
export const profileText = (locale?: LocaleCode) => getProfile(locale).text

export const nameProblem = (name: string, locale?: LocaleCode): string | null =>
  name.trim().length === 0 ? profileText(locale).nameRequired : null

/** PATCH body: only what changed; an emptied Arabic name clears it with null. */
export function buildProfileUpdate(
  current: { name: string; nameAr: string | null },
  next: { name: string; nameAr: string },
): { name?: string; nameAr?: string | null } {
  const out: { name?: string; nameAr?: string | null } = {}
  const name = next.name.trim()
  const nameAr = next.nameAr.trim() || null
  if (name !== current.name) out.name = name
  if (nameAr !== (current.nameAr || null)) out.nameAr = nameAr
  return out
}

/**
 * After leaving or archiving: reload the list; the switcher falls back to
 * another live business, and with none left the user is signed out with the
 * "no business" notice (the same as sign-in does).
 */
export async function afterBusinessGone(businessId: string): Promise<void> {
  if (!(await loadBusinesses())) return
  const { items, select } = useBusinessStore.getState()
  const live = items.filter((i) => i.business.id !== businessId && i.business.status !== 'ARCHIVED')
  if (items.length === 0 || (live.length === 0 && items.every((i) => i.business.status === 'ARCHIVED'))) {
    useSessionStore.setState({ notice: 'noBusiness' })
    await logout()
    return
  }
  if (live[0]) select(live[0].business.id)
}

export const isHiddenByOwner = (m: MyBusiness): boolean =>
  !!m.business.hiddenAt && m.business.hiddenBy !== 'platform'
