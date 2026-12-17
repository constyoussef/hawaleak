import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/**
 * Bilingual strings for the Business account tab & derived business states
 * (ADR-061 P3b-2a).
 */
export const ar = defineSource({
  text: {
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
    logoutAllMessage:
      'هيتقفل حسابك على كل الأجهزة، وده منها. هتسجّل الدخول تاني بالموبايل وكلمة السر.',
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
  },
  categories: {
    restaurant: 'مطعم',
    cafe: 'كافيه',
    pharmacy: 'صيدلية',
    clinic: 'عيادة',
    barbershop: 'حلاق',
    gym: 'جيم',
    lab: 'معمل تحاليل',
    supermarket: 'سوبر ماركت',
    retail: 'محل تجزئة',
  },
  businessState: {
    underReview: 'قيد المراجعة',
    moreInfoRequired: 'مطلوب معلومات إضافية',
    rejected: 'التسجيل اترفض',
    draftRegistration: 'التسجيل لسه مكتملش',
    archived: 'متأرشف',
    suspended: 'موقوف من الإدارة',
    draft: 'مسودة',
    verified: 'نشط وموثّق',
    verificationPending: 'نشط، التوثيق قيد المراجعة',
    verificationRejected: 'نشط، التوثيق اترفض',
    unverified: 'نشط، غير موثّق',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  text: {
    title: 'My account',
    signedInAs: 'Signed in as',
    noPhone: 'Business owner account',
    business: 'My business',
    businessName: 'Business',
    category: 'Category',
    branches: 'Branches',
    status: 'Status',
    switchBusiness: 'Switch business',
    switchTitle: 'Choose business',
    team: 'Team management',
    manage: 'Manage business',
    preferences: 'Preferences',
    appearance: 'Appearance',
    appearanceSystem: 'System',
    appearanceLight: 'Light',
    appearanceDark: 'Dark',
    security: 'Security & privacy',
    logoutAll: 'Sign out of all devices',
    logoutAllTitle: 'Sign out everywhere',
    logoutAllMessage:
      'Your account will be signed out on all devices, including this one. You will need your phone and password to sign back in.',
    logoutAllConfirm: 'Sign out all',
    logoutAllFailed: 'Could not complete the request. Check your connection and try again.',
    help: 'Help & support',
    whatsapp: 'Contact support on WhatsApp',
    whatsappFailed: 'Could not open WhatsApp on this device.',
    about: 'About',
    privacy: 'Privacy policy',
    aboutPage: 'About Hawaleak',
    version: 'Version',
    signOut: 'Sign out',
    signOutTitle: 'Sign out',
    signOutMessage: 'You will sign out on this device and need to sign in again.',
    cancel: 'Cancel',
    openLinkFailed: 'Could not open link.',
  },
  categories: {
    restaurant: 'Restaurant',
    cafe: 'Café',
    pharmacy: 'Pharmacy',
    clinic: 'Clinic',
    barbershop: 'Barbershop',
    gym: 'Gym',
    lab: 'Lab',
    supermarket: 'Supermarket',
    retail: 'Retail store',
  },
  businessState: {
    underReview: 'Under review',
    moreInfoRequired: 'More info required',
    rejected: 'Registration rejected',
    draftRegistration: 'Registration incomplete',
    archived: 'Archived',
    suspended: 'Suspended by admin',
    draft: 'Draft',
    verified: 'Active & verified',
    verificationPending: 'Active, verification under review',
    verificationRejected: 'Active, verification rejected',
    unverified: 'Active, unverified',
  },
})

export const businessAccountCatalogue = createCatalogue(ar, { en })

export function getBusinessAccount(
  locale: LocaleCode = useLanguageStore.getState().language,
) {
  return businessAccountCatalogue.bind(locale)
}

export function useBusinessAccount() {
  const { locale } = useLocale()
  return businessAccountCatalogue.bind(locale)
}
