import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

export const ar = defineSource({
  // Reels screen
  loadingA11y: 'جاري التحميل',
  loadError: 'تعذر تحميل الريلز',
  noReelsYet: 'لا توجد ريلز بعد',
  retry: 'إعادة المحاولة',

  // FloatingActionsOverlay
  unlikeA11y: 'إلغاء الإعجاب',
  likeA11y: 'إعجاب',
  removeSavedA11y: 'إزالة من المحفوظات',
  saveA11y: 'حفظ',
  shareA11y: 'مشاركة',
  mapA11y: 'الخريطة',

  // ReelHeader
  profile: 'حسابي',
  wordmark: 'حواليك',
  unmuteA11y: 'تشغيل الصوت',
  muteA11y: 'كتم الصوت',

  // ReelItem
  shareMessage: 'تفقد مكان {name} على تطبيق حواليك: {crowd}',

  // ReelPrimaryCTA
  goNow: 'اذهب الآن',
  infoA11y: 'معلومات',
})

export const en = defineLocale<typeof ar, 'en'>()({
  loadingA11y: 'Loading',
  loadError: 'Could not load reels',
  noReelsYet: 'No reels yet',
  retry: 'Try again',

  unlikeA11y: 'Unlike',
  likeA11y: 'Like',
  removeSavedA11y: 'Remove from saved',
  saveA11y: 'Save',
  shareA11y: 'Share',
  mapA11y: 'Map',

  profile: 'Profile',
  wordmark: 'Hawaleak',
  unmuteA11y: 'Unmute',
  muteA11y: 'Mute',

  shareMessage: 'Check out {name} on Hawaleak: {crowd}',

  goNow: 'Go now',
  infoA11y: 'Info',
})

export const reelsCatalogue = createCatalogue(ar, { en })
export const reelsStrings = reelsCatalogue.bind('ar')

export function useReelsStrings() {
  const { locale } = useLocale()
  return reelsCatalogue.bind(locale)
}
