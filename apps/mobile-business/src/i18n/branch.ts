import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/** Branches list, branch hub sections and save errors (ADR-061 P3b-2). */
export const ar = defineSource({
  common: {
    retry: 'حاول تاني',
    back: 'رجوع',
    close: 'إغلاق',
    remove: 'شيل',
    opens: 'بيفتح',
    closes: 'بيقفل',
    closed: 'مقفول',
  },
  save: {
    saved: 'اتحفظ',
    failed: 'الحفظ فشل. اتأكد من النت وجرّب تاني.',
    forbidden: 'مالكش صلاحية تعدّل في الفرع ده.',
    notFound: 'الفرع ده مش متاح ليك أو اتشال.',
    invalid: 'البيانات مش مقبولة. راجع اللي كتبته وجرّب تاني.',
    upload: 'الصورة ماترفعتش. اتأكد من النت وجرّب تاني.',
    badPhone: 'الرقم مش صحيح — اكتبه زي 01012345678',
  },
  home: {
    branchesTitle: 'فروعك',
    noBranches: 'مفيش فروع ظاهرة ليك',
    noBranchesHelp: 'لما يتضاف فرع لنشاطك أو يتربط بحسابك هيظهر هنا.',
    error: 'مقدرناش نحمّل بياناتك',
    errorHelp: 'اتأكد من الاتصال وجرّب تاني.',
  },
  branches: {
    title: 'الفروع',
  },
  hub: {
    loadFailed: 'مقدرناش نحمّل الفرع',
    readOnly: 'صلاحيتك مشاهدة فقط، التعديل لصاحب النشاط أو المدير.',
  },
  catalog: {
    title: 'كتالوج نشاطك',
    description: 'هنا هتضيف منتجاتك وخدماتك وتحدّث توافرها.',
    badge: 'قريباً',
  },
  row: {
    open: 'فاتح دلوقتي',
    closed: 'مقفول دلوقتي',
  },
  contact: {
    title: 'الأرقام',
    phone: 'رقم التليفون',
    phoneHelp: 'الرقم اللي الناس بتتصل بيه.',
    whatsapp: 'رقم الواتساب',
    whatsappHelp: 'سيبه فاضي لو مفيش واتساب.',
    save: 'حفظ الأرقام',
  },
  details: {
    title: 'بيقدّم إيه / التوصيل',
    offerings: 'بتقدّم إيه؟',
    delivery: 'عندكم توصيل؟',
    save: 'حفظ التفاصيل',
    offeringsPlaceholder:
      'اكتب الحاجات اللي عندكم، مثلاً: بيتزا، كريب، مشروبات. ({count}/{max})',
  },
  doctors: {
    title: 'الدكاترة',
    none: 'لسه مفيش دكاترة متسجلين هنا',
    staffOnly: 'عشان تضيف أو تشيل دكتور كلم فريق حواليك.',
    loadFailed: 'مقدرناش نحمّل الدكاترة. جرّب تاني.',
    fee: 'سعر الكشف (جنيه)',
    feePlaceholder: 'مثلاً 200',
    byPhone: 'الحجز بالتليفون',
    bookingPhone: 'رقم الحجز',
    bookingHelp: 'لو مختلف عن رقم العيادة.',
    save: 'حفظ',
  },
  hoursEditor: {
    same: 'نفس المواعيد',
    perDay: 'حسب اليوم',
    always: '24 ساعة',
    dayOff: 'يوم الإجازة (لو فيه)',
    dayOpens: '{day} بيفتح',
    dayCloses: '{day} بيقفل',
    dayOpen: '{day} فاتح',
    allDayEveryDay: 'فاتح طول اليوم، كل الأيام.',
    pastMidnight: 'بيقفل بعد نص الليل',
  },
  hours: {
    title: 'مواعيد الشغل',
    locked:
      'مواعيدكم فيها أكتر من فترة في اليوم. كلم فريق حواليك لتعديلها، وتقدر تضيف إجازات من تحت.',
    exceptions: 'إجازات ومواعيد خاصة',
    exceptionsHint:
      'زي العيد أو رمضان أو يوم مقفول. بتغلب على المواعيد العادية في الأيام دي.',
    add: 'ضيف إجازة أو مواعيد خاصة',
    save: 'حفظ المواعيد',
    modeClosed: 'مقفول',
    modeHours: 'مواعيد مختلفة',
    notSet: 'المواعيد مش متسجلة',
    viewOnly: 'تقدر تشوف المواعيد بس، التعديل لصاحب النشاط أو المدير.',
    newException: 'إجازة أو مواعيد خاصة',
    editException: 'تعديل',
    nameLabel: 'الاسم (اختياري)',
    namePlaceholder: 'رمضان، عيد، تجديد...',
    from: 'من يوم',
    to: 'لحد يوم',
    addButton: 'ضيف',
    doneButton: 'تمام',
  },
  photos: {
    title: 'الصور',
    cover: 'صورة المكان من برّه',
    menu: 'صورة المنيو',
    none: 'لسه مفيش صورة',
    take: 'صوّر المكان',
    change: 'غيّر الصورة',
    takeMenu: 'صوّر المنيو',
    changeMenu: 'غيّر المنيو',
  },
  status: {
    title: 'فاتح ولا مقفول دلوقتي؟',
    open: 'فاتح دلوقتي',
    closed: 'مقفول دلوقتي',
    closeIt: 'اقفل مؤقتاً',
    openIt: 'افتح مؤقتاً',
    closeUntil: 'مقفول لحد إمتى؟',
    openUntil: 'فاتح لحد إمتى؟',
    clear: 'رجّع للمواعيد العادية',
  },
  preview: {
    photoCount: {
      zero: '{count} صور',
      one: 'صورة واحدة',
      two: 'صورتين',
      few: '{count} صور',
      many: '{count} صورة',
      other: '{count} صورة',
    },
    call: 'اتصل',
    editHint: 'دوس على أي حاجة في الصفحة عشان تعدّلها.',
    viewHint: 'دي صفحة محلك زي ما الناس بتشوفها.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  common: {
    retry: 'Try again',
    back: 'Back',
    close: 'Close',
    remove: 'Remove',
    opens: 'Opens',
    closes: 'Closes',
    closed: 'Closed',
  },
  save: {
    saved: 'Saved',
    failed: 'Saving failed. Check your connection and try again.',
    forbidden: 'You are not allowed to edit this branch.',
    notFound: 'This branch is not available to you or was removed.',
    invalid:
      'Some details were not accepted. Check what you entered and try again.',
    upload: 'The photo did not upload. Check your connection and try again.',
    badPhone: 'Invalid number. Write it like 01012345678',
  },
  home: {
    branchesTitle: 'Your branches',
    noBranches: 'No branches to show',
    noBranchesHelp:
      'When a branch is added to your business or linked to your account, it shows here.',
    error: 'Could not load your data',
    errorHelp: 'Check your connection and try again.',
  },
  branches: {
    title: 'Branches',
  },
  hub: {
    loadFailed: 'Could not load the branch',
    readOnly: 'You have view-only access. The owner or an admin can edit.',
  },
  catalog: {
    title: 'Your catalog',
    description:
      'Here you will add your products and services and update their availability.',
    badge: 'Soon',
  },
  row: {
    open: 'Open now',
    closed: 'Closed now',
  },
  contact: {
    title: 'Numbers',
    phone: 'Phone number',
    phoneHelp: 'The number people call.',
    whatsapp: 'WhatsApp number',
    whatsappHelp: 'Leave empty if you have no WhatsApp.',
    save: 'Save numbers',
  },
  details: {
    title: 'What you offer / delivery',
    offerings: 'What do you offer?',
    delivery: 'Do you deliver?',
    save: 'Save details',
    offeringsPlaceholder:
      'List what you have, for example: pizza, crêpes, drinks. ({count}/{max})',
  },
  doctors: {
    title: 'Doctors',
    none: 'No doctors registered here yet',
    staffOnly: 'To add or remove a doctor, contact the Hawaleak team.',
    loadFailed: 'Could not load the doctors. Try again.',
    fee: 'Consultation fee (EGP)',
    feePlaceholder: 'e.g. 200',
    byPhone: 'Booking by phone',
    bookingPhone: 'Booking number',
    bookingHelp: 'If different from the clinic number.',
    save: 'Save',
  },
  hoursEditor: {
    same: 'Same hours',
    perDay: 'By day',
    always: '24 hours',
    dayOff: 'Day off (if any)',
    dayOpens: '{day} opens',
    dayCloses: '{day} closes',
    dayOpen: '{day} open',
    allDayEveryDay: 'Open all day, every day.',
    pastMidnight: 'Closes after midnight',
  },
  hours: {
    title: 'Opening hours',
    locked:
      'Your hours have more than one period a day. Contact the Hawaleak team to change them; you can still add days off below.',
    exceptions: 'Days off and special hours',
    exceptionsHint:
      'Like Eid, Ramadan or a closed day. They override the regular hours on those days.',
    add: 'Add a day off or special hours',
    save: 'Save hours',
    modeClosed: 'Closed',
    modeHours: 'Different hours',
    notSet: 'No hours set',
    viewOnly:
      'You can view the hours only; the owner or an admin can edit them.',
    newException: 'Day off or special hours',
    editException: 'Edit',
    nameLabel: 'Name (optional)',
    namePlaceholder: 'Ramadan, Eid, renovation...',
    from: 'From',
    to: 'Until',
    addButton: 'Add',
    doneButton: 'Done',
  },
  photos: {
    title: 'Photos',
    cover: 'Outside photo of the place',
    menu: 'Menu photo',
    none: 'No photo yet',
    take: 'Take a photo of the place',
    change: 'Change photo',
    takeMenu: 'Take a photo of the menu',
    changeMenu: 'Change menu',
  },
  status: {
    title: 'Open or closed right now?',
    open: 'Open now',
    closed: 'Closed now',
    closeIt: 'Close for a while',
    openIt: 'Open for a while',
    closeUntil: 'Closed until when?',
    openUntil: 'Open until when?',
    clear: 'Back to regular hours',
  },
  preview: {
    photoCount: { one: '{count} photo', other: '{count} photos' },
    call: 'Call',
    editHint: 'Tap anything on the page to edit it.',
    viewHint: 'This is your shop page as people see it.',
  },
})

export const branchCatalogue = createCatalogue(ar, { en })

export function getBranchText(
  locale: LocaleCode = useLanguageStore.getState().language,
) {
  return branchCatalogue.bind(locale)
}

export function useBranchText() {
  const { locale } = useLocale()
  return branchCatalogue.bind(locale)
}
