import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/** Business profile screen: name edit, hide, archive, leave (ADR-061 P3b-2). */
export const ar = defineSource({
  text: {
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
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  text: {
    title: 'Business details',
    name: 'Name (English)',
    nameAr: 'Name in Arabic',
    edit: 'Edit details',
    save: 'Save',
    saved: 'Changes saved.',
    nameRequired: 'Name is required.',
    hide: 'Hide business',
    unhide: 'Show business',
    hidden: 'This business is hidden from the public right now.',
    hiddenByPlatform: 'Hawaleak has hidden this business. Contact support if you need details.',
    hideTitle: 'Hide business',
    hideMessage: 'The business and all its branches disappear from search and the public until you show it again.',
    unhideTitle: 'Show business',
    unhideMessage: 'The business will appear in search again.',
    archive: 'Archive business',
    archiveTitle: 'Archive business',
    archiveMessage:
      'Archiving is hard to undo. The business disappears from Hawaleak, its branches close, and you cannot restore it from the app.',
    archiveConfirm: 'Archive for good',
    archived: 'This business is archived.',
    leave: 'Leave business',
    leaveTitle: 'Leave business',
    leaveMessage: 'You will leave this business team and can only rejoin with a new invite.',
    leaveConfirm: 'Leave',
    confirm: 'Confirm',
    danger: 'Sensitive actions',
  },
})

export const profileCatalogue = createCatalogue(ar, { en })

export function getProfile(locale: LocaleCode = useLanguageStore.getState().language) {
  return profileCatalogue.bind(locale)
}

export function useProfile() {
  const { locale } = useLocale()
  return profileCatalogue.bind(locale)
}
