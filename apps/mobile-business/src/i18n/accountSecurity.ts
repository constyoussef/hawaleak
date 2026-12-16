import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

/**
 * Strings for Business account security flows (change password and delete
 * account, ADR-062). `ar` is the source; `en` is typed against it.
 */
export const ar = defineSource({
  rows: {
    changePassword: 'تغيير كلمة السر',
    deleteAccount: 'حذف الحساب',
  },
  common: {
    back: 'رجوع',
    cancel: 'إلغاء',
    throttled: 'حاولت كتير. استنّى شوية وجرّب تاني.',
    network: 'مفيش اتصال بالشبكة. اتأكد من النت وجرّب تاني.',
    unknown: 'حصلت مشكلة. جرّب تاني.',
    internalAccount: 'حسابات فريق العمل بتتعدّل عن طريق الإدارة.',
    contactSupport: 'تواصل مع الدعم على واتساب',
    whatsappFailed: 'مقدرناش نفتح واتساب على الجهاز ده.',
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
    successNoOthers: 'تم تغيير كلمة السر. مفيش أجهزة تانية كانت فاتحة حسابك.',
    successRevoked: {
      zero: 'تم تغيير كلمة السر. مفيش أجهزة تانية كانت فاتحة حسابك.',
      one: 'تم تغيير كلمة السر واتقفل جهاز تاني كان فاتح حسابك.',
      two: 'تم تغيير كلمة السر واتقفل جهازين تانيين كانوا فاتحين حسابك.',
      few: 'تم تغيير كلمة السر واتقفل {count} أجهزة تانية كانت فاتحة حسابك.',
      many: 'تم تغيير كلمة السر واتقفل {count} جهاز تاني كانوا فاتحين حسابك.',
      other: 'تم تغيير كلمة السر واتقفل {count} جهاز تاني كانوا فاتحين حسابك.',
    },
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
      permanent: '• الحساب بيتقفل نهائياً وما ينفعش استرجاعه.',
      phoneFreed: '• رقم موبايلك بيتفك وتقدر تسجّل بيه حساب جديد لو حبيت.',
      membershipsRemoved: '• بتخرج من كل الأنشطة اللي إنت عضو فيها.',
      requestsClosed: '• طلبات الملكية المفتوحة بتتنسحب ونقل الملكية والدعوات المفتوحة بتتلغي.',
      historyKept: '• سجل التعديلات والمراجعة بيفضل محفوظ من غير اسمك أو رقمك.',
    },
    localOwnerHint:
      'أنت المالك لنشاط لسه مش متأرشف. لو أنت المالك الوحيد، انقل الملكية لحد من الفريق أو أرشف النشاط الأول.',
    passwordLabel: 'كلمة السر الحالية للتأكيد',
    submit: 'حذف الحساب نهائياً',
    confirmTitle: 'متأكد إنك عايز تحذف حسابك؟',
    confirmMessage: 'الحساب هيتحذف فوراً ومش هتقدر ترجّعه تاني.',
    confirmAction: 'نعم، احذف الحساب',
    invalidPassword: 'كلمة السر غلط. راجعها وجرّب تاني.',
    soleOwnerTitle: 'لازم تتعامل مع الأنشطة دي الأول',
    soleOwnerActiveHint:
      'أنت المالك الوحيد للأنشطة دي. انقل الملكية لعضو تاني من الفريق أو اطلب أرشفة النشاط قبل الحذف.',
    soleOwnerSuspendedHint:
      'النشاط الموقوف ما ينفعش يتأرشف من التطبيق. تواصل مع الدعم عشان يأرشفه أو يفك الإيقاف الأول.',
    soleOwnerFallback: 'انقل ملكية أنشطتك أو أرشفها الأول قبل حذف الحساب.',
    openTeam: 'إدارة الفريق',
    activeDelivery:
      'عندك مشوار توصيل شغّال دلوقتي في تطبيق الدليفري. خلّص المشوار أو سلّمه الأول قبل حذف الحساب.',
    unsettledBalance:
      'لسه في حسابات مالية أو عهدة مش متصفّية في تطبيق الدليفري. صفّي الرصيد الأول قبل الحذف.',
    riderAccount:
      'الحساب ده مسجّل كابتن دليفري كمان. قفل حسابات التوصيل بيتعمل عن طريق الدعم دلوقتي.',
    businessStatus: {
      DRAFT: 'مسودة',
      ACTIVE: 'نشط',
      SUSPENDED: 'موقوف من الإدارة',
      ARCHIVED: 'متأرشف',
    },
  },
  signIn: {
    accountDeleted: 'تم حذف حسابك نهائياً.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  rows: {
    changePassword: 'Change password',
    deleteAccount: 'Delete account',
  },
  common: {
    back: 'Back',
    cancel: 'Cancel',
    throttled: 'Too many attempts. Please wait a moment and try again.',
    network: 'No network connection. Check your connection and try again.',
    unknown: 'Something went wrong. Please try again.',
    internalAccount: 'Staff accounts are managed by an administrator.',
    contactSupport: 'Contact support on WhatsApp',
    whatsappFailed: 'Could not open WhatsApp on this device.',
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
    successNoOthers: 'Password changed. No other devices were signed in.',
    successRevoked: {
      one: 'Password changed and {count} other device was signed out.',
      other: 'Password changed and {count} other devices were signed out.',
    },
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
      permanent: '• Your account is permanently closed and cannot be recovered.',
      phoneFreed: '• Your phone number is freed so you can register a new account later.',
      membershipsRemoved: '• You are removed from all business memberships.',
      requestsClosed: '• Open claims are withdrawn and pending transfers or invites are cancelled.',
      historyKept: '• Edit and audit history stays anonymised without your name or phone.',
    },
    localOwnerHint:
      'You own a business that is not archived yet. If you are its sole owner, transfer ownership or archive it first.',
    passwordLabel: 'Current password to confirm',
    submit: 'Permanently delete account',
    confirmTitle: 'Are you sure you want to delete your account?',
    confirmMessage: 'Your account will be deleted immediately and cannot be recovered.',
    confirmAction: 'Yes, delete account',
    invalidPassword: 'Incorrect password. Check it and try again.',
    soleOwnerTitle: 'Handle these businesses first',
    soleOwnerActiveHint:
      'You are the sole owner of these businesses. Transfer ownership to another team member or archive the business first.',
    soleOwnerSuspendedHint:
      'Suspended businesses cannot be archived from the app. Contact support to archive or lift the suspension first.',
    soleOwnerFallback: 'Transfer ownership or archive your businesses before deleting your account.',
    openTeam: 'Manage team',
    activeDelivery:
      'You currently have an active delivery in the Delivery app. Finish or release it before deleting your account.',
    unsettledBalance:
      'You still have an unsettled cash or settlement balance in the Delivery app. Settle your balance first.',
    riderAccount:
      'This account is also registered as a delivery rider. Rider account closure is handled through support for now.',
    businessStatus: {
      DRAFT: 'Draft',
      ACTIVE: 'Active',
      SUSPENDED: 'Suspended',
      ARCHIVED: 'Archived',
    },
  },
  signIn: {
    accountDeleted: 'Your account has been permanently deleted.',
  },
})

export const accountSecurityCatalogue = createCatalogue(ar, { en })

/** Bound to Arabic until Business screens migrate onto `useT()` in P3b. */
export const accountSecurity = accountSecurityCatalogue.bind('ar')

export function useAccountSecurity() {
  const { locale } = useLocale()
  return accountSecurityCatalogue.bind(locale)
}
