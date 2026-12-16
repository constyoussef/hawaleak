/**
 * Strings of the account tab (حسابي). The consumer app ships Arabic only
 * (forced RTL, no language switch), so `account` is the Arabic set; the English
 * set is kept in step (same keys, enforced by the type and a test) so adding a
 * language switch later only has to pick the other object.
 */
export interface AccountStrings {
  title: string
  header: {
    guestName: string
    guestNote: string
    staffChip: string
    ownerChip: string
    claimantChip: string
    fallbackName: string
  }
  work: {
    ownerTitle: string
    staffTitle: string
    quickAdd: string
    myAdditions: string
    myAdditionsRecent: (n: string) => string
    myRequests: string
    myRequestsOpen: (n: string) => string
    addBusiness: string
    myPlace: string
  }
  business: {
    title: string
    iAmOwner: string
    iAmOwnerNote: string
  }
  prefs: {
    title: string
    appearance: string
    system: string
    light: string
    dark: string
    appearanceNote: string
  }
  privacy: {
    title: string
    usageTitle: string
    usageOn: string
    usageOff: string
    back: string
    usageNote: string
    usageDetailsTitle: string
    usageDetails: string
    usageLearnMore: string
    usageSignedIn: string
    location: string
    locationNote: string
    area: string
    areaNote: string
    areaNone: string
  }
  support: {
    title: string
    whatsapp: string
    whatsappNote: string
  }
  about: {
    title: string
    aboutApp: string
    privacyPolicy: string
  }
  signOut: {
    row: string
    confirmTitle: string
    confirmMessage: string
    confirm: string
    cancel: string
  }
  team: { signIn: string }
  version: {
    hint: string
    detailsTitle: string
    ok: string
  }
}

export const ar: AccountStrings = {
  title: 'حسابي',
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
    quickAdd: 'إضافة سريعة',
    myAdditions: 'إضافاتي',
    myAdditionsRecent: (n) => `${n} في آخر 7 أيام`,
    myRequests: 'طلباتي',
    myRequestsOpen: (n) => `${n} مفتوح`,
    addBusiness: 'ضيف نشاطي',
    myPlace: 'مكاني',
  },
  business: {
    title: 'للأعمال',
    iAmOwner: 'أنا صاحب مكان',
    iAmOwnerNote: 'اطلب ملكية مكانك أو ضيف نشاطك',
  },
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
}

export const en: AccountStrings = {
  title: 'My account',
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
    quickAdd: 'Quick add',
    myAdditions: 'My additions',
    myAdditionsRecent: (n) => `${n} in the last 7 days`,
    myRequests: 'My requests',
    myRequestsOpen: (n) => `${n} open`,
    addBusiness: 'Add my business',
    myPlace: 'My place',
  },
  business: {
    title: 'For business',
    iAmOwner: 'I own a place',
    iAmOwnerNote: 'Claim your place or add your business',
  },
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
}

/** The language in use: the consumer app is Arabic-only today. */
export const account: AccountStrings = ar
