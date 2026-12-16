import type { MyBusiness } from '@hawaleak/types'
import { ltr } from '@/lib/appVersion'

/**
 * Account tab: every string, link and derived state in one place.
 * The app is Arabic only (ADR-048); English arrives with the V1 interface
 * work in business-plan.md, and these constants are the list it will move.
 */
export const ACCOUNT_TEXT = {
  title: 'حسابي',
  signedInAs: 'مسجّل بالرقم',
  noPhone: 'حساب صاحب نشاط',
  business: 'نشاطي التجاري',
  businessName: 'النشاط',
  category: 'النوع',
  branches: 'الفروع',
  status: 'الحالة',
  switchBusiness: 'تغيير النشاط',
  switchTitle: 'اختار النشاط',
  team: 'إدارة الفريق',
  manage: 'إدارة النشاط',
  preferences: 'التفضيلات',
  appearance: 'المظهر',
  appearanceSystem: 'تلقائي',
  appearanceLight: 'فاتح',
  appearanceDark: 'داكن',
  security: 'الأمان والخصوصية',
  logoutAll: 'تسجيل الخروج من كل الأجهزة',
  logoutAllTitle: 'الخروج من كل الأجهزة',
  logoutAllMessage: 'هيتقفل حسابك على كل الأجهزة، وده منها. هتسجّل الدخول تاني بالموبايل وكلمة السر.',
  logoutAllConfirm: 'خروج من الكل',
  logoutAllFailed: 'مقدرناش ننفّذ الطلب. اتأكد من الشبكة وجرّب تاني.',
  help: 'المساعدة والدعم',
  whatsapp: 'تواصل مع الدعم على واتساب',
  whatsappFailed: 'مقدرناش نفتح واتساب على الجهاز ده.',
  about: 'عن التطبيق',
  privacy: 'سياسة الخصوصية',
  aboutPage: 'عن حواليك',
  version: 'الإصدار',
  signOut: 'تسجيل الخروج',
  signOutTitle: 'تسجيل الخروج',
  signOutMessage: 'هتخرج من الحساب على الجهاز ده وتحتاج تسجّل الدخول تاني.',
  cancel: 'إلغاء',
  openLinkFailed: 'مقدرناش نفتح الرابط.',
} as const

/** Same support number and pages as the consumer app's account tab. */
export const SUPPORT_WHATSAPP = '201555822172'
export const PRIVACY_URL = 'https://hawaleak.com/ar/privacy'
export const ABOUT_URL = 'https://hawaleak.com/ar/about'
export const supportWhatsappUrl = (): string => `https://wa.me/${SUPPORT_WHATSAPP}`

/** Business category slugs the API sends, in Arabic. An unknown slug shows no row. */
export const CATEGORY_AR: Record<string, string> = {
  restaurant: 'مطعم',
  cafe: 'كافيه',
  pharmacy: 'صيدلية',
  clinic: 'عيادة',
  barbershop: 'حلاق',
  gym: 'جيم',
  lab: 'معمل تحاليل',
  supermarket: 'سوبر ماركت',
  retail: 'محل تجزئة',
}
export const categoryLabel = (slug: string): string | null => CATEGORY_AR[slug] ?? null

/** The owner's phone, kept left-to-right inside the Arabic line. */
export const phoneLabel = (phone: string | null | undefined): string =>
  phone ? ltr(phone) : ACCOUNT_TEXT.noPhone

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
export function businessState(m: MyBusiness): BusinessState {
  const b = m.business
  const reg = b.registration
  if (reg) {
    switch (reg.state) {
      case 'UNDER_REVIEW':
        return { label: 'قيد المراجعة', tone: 'neutral' }
      case 'MORE_INFO_REQUIRED':
        return { label: 'مطلوب معلومات إضافية', tone: 'warn', ...(reg.infoRequest ? { detail: reg.infoRequest } : {}) }
      case 'REJECTED':
        return { label: 'التسجيل اترفض', tone: 'warn', ...(reg.reason ? { detail: reg.reason } : {}) }
      case 'DRAFT':
        return { label: 'التسجيل لسه مكتملش', tone: 'neutral' }
    }
  }
  if (b.status === 'ARCHIVED') return { label: 'متأرشف', tone: 'neutral' }
  if (b.status === 'SUSPENDED') return { label: 'موقوف من الإدارة', tone: 'warn' }
  if (b.status === 'DRAFT') return { label: 'مسودة', tone: 'neutral' }
  switch (b.verification) {
    case 'VERIFIED':
      return { label: 'نشط وموثّق', tone: 'good' }
    case 'PENDING':
      return { label: 'نشط، التوثيق قيد المراجعة', tone: 'neutral' }
    case 'REJECTED':
      return { label: 'نشط، التوثيق اترفض', tone: 'warn' }
    default:
      return { label: 'نشط، غير موثّق', tone: 'neutral' }
  }
}
