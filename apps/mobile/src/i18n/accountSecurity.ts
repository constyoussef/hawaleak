import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Bilingual strings for Consumer app account security screens (ADR-062 / ADR-063):
 * change password (`/privacy/password`) and delete account (`/privacy/delete-account`).
 */
export const ar = defineSource({
  back: 'رجوع',
  changePassword: {
    title: 'تغيير كلمة المرور',
    subtitle: 'هتفضل مسجّل دخول هنا، وهنسجّل خروج من أي جهاز تاني.',
    currentLabel: 'كلمة المرور الحالية',
    newLabel: 'كلمة المرور الجديدة',
    confirmLabel: 'تأكيد كلمة المرور الجديدة',
    minLengthHelper: '8 حروف على الأقل',
    submit: 'حفظ كلمة المرور',
    errors: {
      required: 'اكتب الحقل ده.',
      tooShort: 'كلمة المرور الجديدة لازم تكون 8 حروف على الأقل.',
      sameAsCurrent: 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.',
      mismatch: 'كلمتا المرور مش متطابقتين.',
      invalidPassword: 'كلمة المرور الحالية غلط.',
      passwordUnchanged: 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.',
      internalAccount: 'حسابات فريق العمل بتتغير من الإدارة.',
      rateLimited: 'محاولات كتير في وقت قصير. استنى شوية وجرب تاني.',
      generic: 'مقدرناش نغير كلمة المرور دلوقتي. جرب تاني.',
    },
    successOnlyThisDevice: 'اتغيرت كلمة المرور.',
    successRevokedOthers: 'اتغيرت كلمة المرور واتقفل {n} جهاز تاني.',
  },
  deleteAccount: {
    title: 'حذف الحساب',
    intro: 'الحذف فوري ونهائي ومش بيتلغي.',
    consequencesTitle: 'إيه اللي هيحصل؟',
    consequences: {
      profileCleared: 'هيتشال رقم تليفونك واسمك، وتقدر تسجّل بالرقم ده تاني بعدين.',
      sessionsEnded: 'هتخرج من كل الأجهزة فوراً.',
      requestsCancelled: 'أي طلب ملكية أو نقل ملكية لسه مفتوح هيتلغي.',
      savedStaysLocal: 'الأماكن المحفوظة على تليفونك هتفضل زي ما هي.',
    },
    passwordLabel: 'كلمة المرور الحالية للتأكيد',
    passwordPlaceholder: 'اكتب كلمة مرورك',
    submitButton: 'حذف حسابي نهائياً',
    confirmTitle: 'متأكد إنك عايز تحذف حسابك؟',
    confirmMessage: 'مافيش رجوع في الخطوة دي.',
    confirmAction: 'احذف الحساب',
    cancelAction: 'إلغاء',
    deletedToast: 'اتحذف حسابك.',
    contactSupport: 'تواصل مع الدعم',
    listSeparator: '، ',
    errors: {
      required: 'اكتب كلمة مرورك الحالية.',
      invalidPassword: 'كلمة المرور غلط.',
      internalAccount: 'حسابات فريق العمل بتتدار من الإدارة ومينفعش تتحذف من هنا.',
      soleOwnerActive:
        'أنت المالك الوحيد لنشاط: {names}. انقل الملكية من تطبيق الأعمال الأول.',
      soleOwnerSuspended:
        'أنت المالك الوحيد لنشاط متوقف: {names}. تواصل مع الدعم الأول.',
      activeDelivery: 'عندك طلب توصيل شغّال دلوقتي. خلّصه أو الغيه من تطبيق التوصيل الأول.',
      unsettledBalance: 'عندك رصيد لسه ما اتسواش. تواصل مع الدعم الأول.',
      rateLimited: 'محاولات كتير في وقت قصير. استنى شوية وجرب تاني.',
      generic: 'مقدرناش نحذف الحساب دلوقتي. جرب تاني.',
    },
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  back: 'Back',
  changePassword: {
    title: 'Change password',
    subtitle: 'You will stay signed in here; all other devices will be signed out.',
    currentLabel: 'Current password',
    newLabel: 'New password',
    confirmLabel: 'Confirm new password',
    minLengthHelper: 'At least 8 characters',
    submit: 'Save password',
    errors: {
      required: 'This field is required.',
      tooShort: 'New password must be at least 8 characters.',
      sameAsCurrent: 'New password must differ from your current password.',
      mismatch: 'Passwords do not match.',
      invalidPassword: 'Current password is incorrect.',
      passwordUnchanged: 'New password must differ from your current password.',
      internalAccount: 'Staff accounts are managed by an administrator.',
      rateLimited: 'Too many attempts. Please wait a moment and try again.',
      generic: 'Could not change password right now. Please try again.',
    },
    successOnlyThisDevice: 'Password changed.',
    successRevokedOthers: 'Password changed and {n} other session(s) signed out.',
  },
  deleteAccount: {
    title: 'Delete account',
    intro: 'Deletion is immediate, permanent, and cannot be undone.',
    consequencesTitle: 'What happens',
    consequences: {
      profileCleared: 'Your phone number and name are cleared so you can register again later.',
      sessionsEnded: 'You are signed out on every device right away.',
      requestsCancelled: 'Any open ownership claim or transfer request is cancelled.',
      savedStaysLocal: 'Places saved locally on this phone stay untouched.',
    },
    passwordLabel: 'Current password to confirm',
    passwordPlaceholder: 'Enter your password',
    submitButton: 'Delete my account permanently',
    confirmTitle: 'Delete your account?',
    confirmMessage: 'This action cannot be undone.',
    confirmAction: 'Delete account',
    cancelAction: 'Cancel',
    deletedToast: 'Your account has been deleted.',
    contactSupport: 'Contact support',
    listSeparator: ', ',
    errors: {
      required: 'Enter your current password.',
      invalidPassword: 'Password is incorrect.',
      internalAccount: 'Staff accounts are managed by an administrator and cannot be deleted here.',
      soleOwnerActive:
        'You are the sole owner of: {names}. Transfer ownership in the Business app first.',
      soleOwnerSuspended:
        'You are the sole owner of a suspended business: {names}. Contact support first.',
      activeDelivery: 'You have an active delivery run. Finish or drop it in the Delivery app first.',
      unsettledBalance: 'You have an unsettled balance. Contact support first.',
      rateLimited: 'Too many attempts. Please wait a moment and try again.',
      generic: 'Could not delete your account right now. Please try again.',
    },
  },
})

export const accountSecurityCatalogue = createCatalogue(ar, { en })

export const accountSecurity = accountSecurityCatalogue.bind('ar')

/** The account-security strings in the active language. */
export function useAccountSecurityStrings() {
  const { locale } = useLocale()
  return accountSecurityCatalogue.bind(locale)
}
