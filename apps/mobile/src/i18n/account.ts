import { createCatalogue, defineLocale, defineSource, useLocale, type LocaleCode } from '@hawaleak/i18n'

/**
 * Strings of the account tab (حسابي), on `@hawaleak/i18n` (ADR-061). `ar` is
 * the source; `en` is typed against it, so a missing key, an extra key or a
 * different `{placeholder}` is a compile error. The app is Arabic-only until
 * the native direction change ships (plan phase P2), so `account` is the
 * Arabic set and no screen offers English yet.
 */
export const ar = defineSource({
  title: 'أنت',
  header: {
    guestName: 'زائر',
    guestNote: 'بتتصفح من غير حساب. المحفوظات على تليفونك بس.',
    staffChip: 'فريق العمل',
    ownerChip: 'صاحب مكان',
    claimantChip: 'طلب ملكية',
    fallbackName: 'حسابي',
  },
  work: {
    ownerTitle: 'نشاطي',
    staffTitle: 'مساحة العمل',
    quickAdd: 'ضيف مكان',
    quickAddNote: 'إضافة سريعة من الموقع',
    myAdditions: 'إضافاتي',
    myAdditionsRecent: '{n} في آخر 7 أيام',
    myRequests: 'طلباتي',
    myRequestsOpen: '{n} مفتوح',
    myPlace: 'مكاني',
  },
  business: {
    title: 'للأعمال',
    iAmOwner: 'أنا صاحب مكان',
    iAmOwnerNote: 'اطلب ملكية مكانك',
  },
  settings: {
    title: 'الإعدادات',
    locationOn: 'مسموح',
    locationOff: 'غير مسموح',
    locationAsk: 'لم يُطلب',
  },
  tiles: { saved: 'محفوظات' },
  saved: { title: 'اللي حفظته', all: 'الكل' },
  accountGroup: { title: 'الحساب' },
  prefs: {
    title: 'التفضيلات',
    appearance: 'المظهر',
    system: 'النظام',
    light: 'فاتح',
    dark: 'غامق',
    appearanceNote: '«النظام» بيتبع إعداد التليفون.',
  },
  privacy: {
    title: 'الخصوصية والأمان',
    usageTitle: 'مشاركة بيانات الاستخدام',
    usageOn: 'مفعّلة',
    usageOff: 'متوقفة',
    back: 'رجوع',
    usageNote: 'بتساعدنا نعرف الناس في منطقتك محتاجة إيه. من غير اسمك ولا رقمك.',
    usageDetailsTitle: 'إيه اللي بنجمعه؟',
    usageDetails:
      'بنسجل فتح التطبيق والأماكن اللي بتفتحها ومرات الاتصال والاتجاهات، مربوطة برقم عشوائي على تليفونك مش بيدل عليك. البحث بيتبعت من غير الرقم ده. بنمسح البيانات بعد 90 يوم، ولو قفلته بنبطل نبعت ونمسح الرقم.',
    usageLearnMore: 'اعرف أكتر',
    usageSignedIn: 'مفيش حاجة بتتسجل وانت داخل بحساب.',
    location: 'إذن الموقع',
    locationNote: 'الإذن من إعدادات التليفون. المنطقة اللي بتتصفحها بتتحدد لوحدها وبتختارها منفصل.',
    area: 'منطقتي',
    areaNote: 'المنطقة اللي بتتصفحها',
    areaNone: 'لسه ما اخترتش',
    changePassword: 'تغيير كلمة المرور',
    deleteAccount: 'حذف الحساب',
  },
  support: {
    title: 'المساعدة',
    whatsapp: 'تواصل معنا على واتساب',
    whatsappNote: 'اسأل أو بلّغ عن مشكلة',
  },
  about: {
    title: 'عن التطبيق',
    aboutApp: 'عن حواليك',
    privacyPolicy: 'سياسة الخصوصية',
  },
  signOut: {
    row: 'تسجيل الخروج',
    confirmTitle: 'تسجيل الخروج؟',
    confirmMessage: 'هتحتاج تدخل تاني عشان تفتح حسابك.',
    confirm: 'اخرج',
    cancel: 'لأ',
  },
  team: { signIn: 'دخول فريق العمل' },
  version: {
    hint: 'اضغط مطولاً لعرض تفاصيل البناء',
    detailsTitle: 'تفاصيل البناء',
    ok: 'تمام',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  title: 'You',
  header: {
    guestName: 'Guest',
    guestNote: 'You are browsing without an account. Saved places stay on this phone.',
    staffChip: 'Team',
    ownerChip: 'Place owner',
    claimantChip: 'Ownership request',
    fallbackName: 'My account',
  },
  work: {
    ownerTitle: 'My activity',
    staffTitle: 'Workspace',
    quickAdd: 'Add a place',
    quickAddNote: 'Quick add on site',
    myAdditions: 'My additions',
    myAdditionsRecent: '{n} in the last 7 days',
    myRequests: 'My requests',
    myRequestsOpen: '{n} open',
    myPlace: 'My place',
  },
  business: {
    title: 'For business',
    iAmOwner: 'I own a place',
    iAmOwnerNote: 'Claim your place',
  },
  settings: {
    title: 'Settings',
    locationOn: 'Allowed',
    locationOff: 'Not allowed',
    locationAsk: 'Not asked',
  },
  tiles: { saved: 'Saved' },
  saved: { title: 'Saved by you', all: 'All' },
  accountGroup: { title: 'Account' },
  prefs: {
    title: 'Preferences',
    appearance: 'Appearance',
    system: 'System',
    light: 'Light',
    dark: 'Dark',
    appearanceNote: '"System" follows the phone setting.',
  },
  privacy: {
    title: 'Privacy and security',
    usageTitle: 'Share usage data',
    usageOn: 'On',
    usageOff: 'Off',
    back: 'Back',
    usageNote: 'Helps us learn what people in your area need. Without your name or number.',
    usageDetailsTitle: 'What we collect',
    usageDetails:
      'We record app opens, the places you open, and calls, WhatsApp and directions taps, tied to a random ID on your phone that does not identify you. Searches are sent without that ID. Data is deleted after 90 days; turn it off and we stop sending and delete the ID.',
    usageLearnMore: 'Learn more',
    usageSignedIn: 'Nothing is recorded while you are signed in.',
    location: 'Location permission',
    locationNote: 'The permission is in your phone settings. The area you browse is chosen separately.',
    area: 'My area',
    areaNote: 'The area you are browsing',
    areaNone: 'Not chosen yet',
    changePassword: 'Change password',
    deleteAccount: 'Delete account',
  },
  support: {
    title: 'Help',
    whatsapp: 'Contact us on WhatsApp',
    whatsappNote: 'Ask a question or report a problem',
  },
  about: {
    title: 'About',
    aboutApp: 'About Hawaleak',
    privacyPolicy: 'Privacy policy',
  },
  signOut: {
    row: 'Sign out',
    confirmTitle: 'Sign out?',
    confirmMessage: 'You will need to sign in again to open your account.',
    confirm: 'Sign out',
    cancel: 'Cancel',
  },
  team: { signIn: 'Team sign-in' },
  version: {
    hint: 'Long press for build details',
    detailsTitle: 'Build details',
    ok: 'OK',
  },
})

export const accountCatalogue = createCatalogue(ar, { en })

/** Today's strings: Arabic. `account.work.myAdditionsRecent({ n })` fills placeholders. */
export const account = accountCatalogue.bind('ar')

/** The account strings in `locale` (for helpers outside components). */
export const accountIn = (locale: LocaleCode) => accountCatalogue.bind(locale)

/** The account strings in the active language. */
export function useAccountStrings() {
  const { locale } = useLocale()
  return accountCatalogue.bind(locale)
}
