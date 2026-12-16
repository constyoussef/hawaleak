import type { MyBusiness, OwnerPlace } from '@hawaleak/types'
import { activeOverride, cairoDayKey, cairoTimeLabel, overrideLabel } from '@/lib/ownerStatus'

export const SHOP_TEXT = {
  previewTitle: 'الناس شايفة محلك كده',
  needsTitle: 'محتاج منك',
  allGood: 'مفيش حاجة محتاجة منك دلوقتي.',
  name: 'الاسم',
  hours: 'المواعيد',
  phone: 'التليفون',
  delivery: 'التوصيل',
  photos: 'الصور',
  notSet: 'مش مكتوب',
  delivers: 'بيوصّل',
  noDelivery: 'مفيش توصيل',
  open24: 'مفتوح 24 ساعة',
  openNow: 'فاتح دلوقتي',
  closedNow: 'مقفول دلوقتي',
  edit: 'عدّل',
  viewOnly: 'صلاحيتك مشاهدة فقط، فتح وقفل المحل لصاحب النشاط أو المدير.',
  switchOpen: 'افتح المحل',
  switchClose: 'اقفل المحل',
  tapToChange: 'اضغط الزرار لتغيير الحالة لفترة',
  branch: 'الفرع',
} as const

/** A short Arabic line about the hours, built only from what the API returned. */
export function hoursSummary(place: OwnerPlace, now = new Date()): string {
  if (place.isOpen24Hours) return SHOP_TEXT.open24
  const s = place.openStatus
  if (s) {
    if (s.openNow && s.closesAt) return `بيقفل ${when(new Date(s.closesAt), now)}`
    if (!s.openNow && s.opensAt) return `بيفتح ${when(new Date(s.opensAt), now)}`
  }
  if ((place.hours ?? []).length > 0) return 'المواعيد مسجلة'
  return SHOP_TEXT.notSet
}

function when(at: Date, now: Date): string {
  if (isNaN(at.getTime())) return ''
  const day = cairoDayKey(at) === cairoDayKey(now) ? '' : 'بكرة '
  return `${day}${cairoTimeLabel(at)}`
}

/** What the sign says under the switch. */
export function statusLine(place: OwnerPlace, now = new Date()): string {
  const override = activeOverride(place, now)
  if (override) return overrideLabel(override, now)
  if (place.openStatus === null) return SHOP_TEXT.notSet
  return hoursSummary(place, now)
}

export const photoCount = (p: OwnerPlace): number =>
  new Set([...(p.coverImage ? [p.coverImage] : []), ...(p.images ?? [])]).size

export type NeedKey =
  | 'suspended'
  | 'rejected'
  | 'pending'
  | 'hidden'
  | 'override'
  | 'photos'
  | 'phone'
  | 'hours'
  | 'landmark'

export interface Need {
  key: NeedKey
  title: string
  hint: string
  /** `warn` rows get an amber dot with the words; the rest a brand dot. */
  tone: 'warn' | 'info'
}

/**
 * The few things that need the owner, computed only from what the API
 * returned for the business and this branch. Nothing is guessed: a missing
 * value is a need, a present one is not.
 */
export function needsFor(
  place: OwnerPlace,
  business: MyBusiness['business'],
  now = new Date(),
): Need[] {
  const out: Need[] = []
  if (business.status === 'SUSPENDED')
    out.push({ key: 'suspended', title: 'نشاطك موقوف', hint: 'كلّم فريق حواليك عشان يرجع.', tone: 'warn' })
  if (business.verification === 'REJECTED')
    out.push({ key: 'rejected', title: 'التوثيق اترفض', hint: 'كلّم فريق حواليك عشان تعرف السبب.', tone: 'warn' })
  if (business.verification === 'PENDING')
    out.push({ key: 'pending', title: 'التوثيق تحت المراجعة', hint: 'لسه محتاج مراجعة من فريق حواليك.', tone: 'info' })
  if (business.hiddenAt)
    out.push({ key: 'hidden', title: 'نشاطك مخفي عن الناس', hint: 'الناس مش شايفينه في البحث دلوقتي.', tone: 'warn' })
  const override = activeOverride(place, now)
  if (override)
    out.push({
      key: 'override',
      title: overrideLabel(override, now),
      hint: 'رجّع للمواعيد العادية من الزرار فوق.',
      tone: 'info',
    })
  if (photoCount(place) === 0)
    out.push({ key: 'photos', title: 'مفيش صورة للمحل', hint: 'ضيف صورة عشان الناس تشوف محلك.', tone: 'info' })
  if (!place.phone)
    out.push({ key: 'phone', title: 'مفيش رقم تليفون', hint: 'ضيف رقم عشان الناس تتصل بيك.', tone: 'info' })
  if (!place.isOpen24Hours && (place.hours ?? []).length === 0)
    out.push({ key: 'hours', title: 'مواعيد الشغل مش مكتوبة', hint: 'اكتب مواعيدك عشان الناس تعرف تيجي إمتى.', tone: 'info' })
  if (!place.landmark && !place.landmarkAr)
    out.push({ key: 'landmark', title: 'ضيف علامة تدل على المحل', hint: 'زي "جنب الجامع" عشان الناس توصلك أسرع.', tone: 'info' })
  return out
}
