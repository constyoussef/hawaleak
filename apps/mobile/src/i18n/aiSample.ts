/**
 * Dev-only sample data for the UI prototype. Never shipped; never shown in production builds.
 * Fictional names, phones and offerings, in Arabic. They live under src/i18n
 * because they are user-facing text and the Arabic guard ignores that folder.
 */
export const SAMPLE = {
  copyCentre: { name: 'مركز النور للطباعة والتصوير', offering: 'ورق وأقلام' },
  bookshop: { name: 'مكتبة الأمل', offering: 'كتب وأدوات مدرسية' },
  grocery: { name: 'بقالة السلام', offering: 'مستلزمات يومية' },
  pharmacies: {
    one: { name: 'صيدلية الشفاء' },
    two: { name: 'صيدلية الحياة' },
    three: { name: 'صيدلية المدينة' },
  },
} as const

/** What the scripted "understood" step says the user needs (the real one echoes the user's own words). */
export const NEED = {
  paper: 'ورق وقلم',
  medicine: 'دوا',
  nothing: 'لابتوب',
} as const
