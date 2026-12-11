import type { MyBusiness } from '@hawaleak/types'
import { logout } from '@/lib/auth'
import { loadBusinesses } from '@/lib/businessData'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useSessionStore } from '@/store/useSessionStore'

export const PROFILE_TEXT = {
  title: 'بيانات النشاط',
  name: 'الاسم (إنجليزي)',
  nameAr: 'الاسم بالعربي',
  edit: 'تعديل البيانات',
  save: 'حفظ',
  saved: 'اتحفظت التعديلات.',
  nameRequired: 'الاسم مطلوب.',
  hide: 'إخفاء النشاط',
  unhide: 'إظهار النشاط',
  hidden: 'النشاط مخفي عن الناس دلوقتي.',
  hiddenByPlatform: 'النشاط مخفي من إدارة حواليك. كلّم الدعم لو محتاج توضيح.',
  hideTitle: 'إخفاء النشاط',
  hideMessage: 'النشاط وكل فروعه هيختفوا من البحث وعن الناس لحد ما تظهره تاني.',
  unhideTitle: 'إظهار النشاط',
  unhideMessage: 'النشاط هيرجع يظهر للناس في البحث.',
  archive: 'أرشفة النشاط',
  archiveTitle: 'أرشفة النشاط',
  archiveMessage:
    'الأرشفة صعب الرجوع فيها. النشاط هيختفي من حواليك وفروعه هتتقفل، ومش هتقدر ترجّعه من التطبيق.',
  archiveConfirm: 'أرشفة نهائية',
  archived: 'النشاط ده متأرشف.',
  leave: 'ترك النشاط',
  leaveTitle: 'ترك النشاط',
  leaveMessage: 'هتخرج من فريق النشاط ده ومش هتقدر تدخله تاني غير بدعوة جديدة.',
  leaveConfirm: 'ترك',
  confirm: 'تأكيد',
  danger: 'إجراءات حساسة',
} as const

export const nameProblem = (name: string): string | null =>
  name.trim().length === 0 ? PROFILE_TEXT.nameRequired : null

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
