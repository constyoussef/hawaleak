import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Strings for Delivery app account security flows (change password and delete
 * account, ADR-063). `ar` is the source; `en` is typed against it.
 */
export const ar = defineSource({
  section: {
    title: 'الأمان والحساب',
    changePassword: 'تغيير كلمة السر',
    deleteAccount: 'حذف الحساب',
  },
  common: {
    back: 'رجوع',
    throttled: 'حاولت كتير. استنّى شوية وجرّب تاني.',
    network: 'مفيش اتصال بالشبكة. اتأكد من النت وجرّب تاني.',
    unknown: 'حصلت مشكلة. جرّب تاني.',
  },
  password: {
    title: 'تغيير كلمة السر',
    note: 'تغيير كلمة السر بيقفل حسابك على كل الأجهزة التانية، وبيسيبك داخل على الجهاز ده.',
    current: 'كلمة السر الحالية',
    next: 'كلمة السر الجديدة',
    confirm: 'تأكيد كلمة السر الجديدة',
    helper: 'من 8 لـ 72 حرف، ومختلفة عن الحالية.',
    submit: 'حفظ كلمة السر الجديدة',
    submitting: 'جاري الحفظ…',
    doneBack: 'رجوع للحساب',
    success: 'تم تغيير كلمة السر واتقفل حسابك على أي جهاز تاني.',
    errors: {
      currentRequired: 'اكتب كلمة السر الحالية.',
      lengthRange: 'كلمة السر الجديدة لازم تكون من 8 لـ 72 حرف.',
      sameAsCurrent: 'كلمة السر الجديدة لازم تختلف عن الحالية.',
      mismatch: 'تأكيد كلمة السر مش مطابق للجديدة.',
      invalidCurrent: 'كلمة السر الحالية غلط.',
    },
  },
  delete: {
    title: 'حذف الحساب',
    summaryTitle: 'قبل ما تحذف حسابك',
    summaryLead: 'حذف الحساب بيحصل فوراً ومينفعش الرجوع فيه:',
    effects: {
      permanent: '• حسابك كمندوب وحسابك العام بيتقفلوا نهائياً ومينفعش استرجاعهم.',
      activeRunRule: '• لو عندك مشوار شغّال دلوقتي، لازم تخلّصه أو تتواصل مع الإدارة لتسليمه الأول.',
      offersDeclined: '• أي عروض مشاوير مفتوحة هتترفض تلقائياً.',
      documentsRetention: '• صور المستندات بتتحذف خلال 30 يوم من الحذف، وسجل المشاوير والمحاسبة بيفضل محفوظ من غير اسمك أو رقمك.',
      phoneFreed: '• رقم موبايلك بيتفك وتقدر تسجّل بيه حساب عام جديد، والتسجيل كمندوب تاني بيحتاج مراجعة الإدارة.',
    },
    activeRunHint: 'عندك مشوار شغّال دلوقتي. خلّصه أو سلّمه الأول قبل ما تحذف الحساب.',
    passwordLabel: 'كلمة السر الحالية للتأكيد',
    slideConfirm: 'اسحب لحذف الحساب نهائياً',
    confirmButton: 'حذف الحساب نهائياً',
    busyButton: 'جاري حذف الحساب…',
    errors: {
      invalidPassword: 'كلمة السر غلط. راجعها وجرّب تاني.',
      activeDelivery: 'عندك مشوار شغّال دلوقتي. خلّصه أو اتواصل مع الإدارة لتسليمه الأول.',
      unsettledBalance: 'لسه في حسابات مالية أو عهدة مش متصفّية. صفّي الرصيد مع الإدارة الأول.',
      soleOwnerTitle: 'أنت المالك الوحيد للأنشطة دي في حواليك بيزنس',
      soleOwnerHint: 'حسابك مربوط كمالك وحيد لأنشطة لسه مش متأرشفة. انقل الملكية أو أرشفها الأول من تطبيق حواليك بيزنس:',
      businessStatus: {
        DRAFT: 'مسودة',
        ACTIVE: 'نشط',
        SUSPENDED: 'موقوف من الإدارة',
        ARCHIVED: 'متأرشف',
      },
    },
  },
  signIn: {
    accountDeleted: 'تم حذف حسابك نهائياً.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  section: {
    title: 'Security & account',
    changePassword: 'Change password',
    deleteAccount: 'Delete account',
  },
  common: {
    back: 'Back',
    throttled: 'Too many attempts. Please wait a moment and try again.',
    network: 'No network connection. Check your connection and try again.',
    unknown: 'Something went wrong. Please try again.',
  },
  password: {
    title: 'Change password',
    note: 'Changing your password signs out all your other devices and keeps you signed in here.',
    current: 'Current password',
    next: 'New password',
    confirm: 'Confirm new password',
    helper: '8 to 72 characters, different from your current password.',
    submit: 'Save new password',
    submitting: 'Saving…',
    doneBack: 'Back to account',
    success: 'Password changed and any other signed-in devices were signed out.',
    errors: {
      currentRequired: 'Enter your current password.',
      lengthRange: 'New password must be 8 to 72 characters.',
      sameAsCurrent: 'New password must be different from your current one.',
      mismatch: 'Password confirmation does not match.',
      invalidCurrent: 'Current password is incorrect.',
    },
  },
  delete: {
    title: 'Delete account',
    summaryTitle: 'Before you delete your account',
    summaryLead: 'Account deletion happens immediately and cannot be undone:',
    effects: {
      permanent: '• Your rider profile and account are permanently closed and cannot be recovered.',
      activeRunRule: '• If you have an active delivery right now, finish it or ask dispatch to release it first.',
      offersDeclined: '• Any open delivery offers are automatically declined.',
      documentsRetention: '• Verification document images are deleted within 30 days; delivery and ledger history stay anonymised without your name or phone.',
      phoneFreed: '• Your phone number is freed to register a new account; re-applying as a rider still requires admin vetting.',
    },
    activeRunHint: 'You currently have an active delivery. Finish or release it before deleting your account.',
    passwordLabel: 'Current password to confirm',
    slideConfirm: 'Slide to permanently delete account',
    confirmButton: 'Permanently delete account',
    busyButton: 'Deleting account…',
    errors: {
      invalidPassword: 'Incorrect password. Check it and try again.',
      activeDelivery: 'You currently have an active delivery. Finish it or ask dispatch to release it first.',
      unsettledBalance: 'You still have an unsettled cash or settlement balance. Settle with dispatch first.',
      soleOwnerTitle: 'You are the sole owner of these businesses',
      soleOwnerHint: 'Your account is also the sole owner of businesses that are not archived yet. Transfer ownership or archive them first in Hawaleak Business:',
      businessStatus: {
        DRAFT: 'Draft',
        ACTIVE: 'Active',
        SUSPENDED: 'Suspended',
        ARCHIVED: 'Archived',
      },
    },
  },
  signIn: {
    accountDeleted: 'Your account has been permanently deleted.',
  },
})

export const accountSecurityCatalogue = createCatalogue(ar, { en })

/** Bound to Arabic until Delivery screens migrate onto `useT()` in P3c. */
export const accountSecurity = accountSecurityCatalogue.bind('ar')

export function useAccountSecurity() {
  const { locale } = useLocale()
  return accountSecurityCatalogue.bind(locale)
}
