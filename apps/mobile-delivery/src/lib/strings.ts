/** Arabic-only copy of the rider app, in one place. */
export const STR = {
  appName: 'حواليك دليفري',
  phone: 'رقم الموبايل',
  password: 'كلمة السر',
  signIn: 'تسجيل الدخول',
  signingIn: 'جاري الدخول…',
  // No support number exists in the repo yet: text only (flagged in the P7.0.5 report).
  contactAdmin: 'لو نسيت كلمة السر أو محتاج مساعدة، تواصل مع الإدارة.',
  expired: 'انتهت جلستك. سجّل الدخول تاني.',

  changePasswordTitle: 'غيّر كلمة السر',
  changePasswordHint:
    'دي أول مرة تدخل. اختار كلمة سر جديدة من ٨ حروف على الأقل عشان تكمّل.',
  currentPassword: 'كلمة السر الحالية',
  newPassword: 'كلمة السر الجديدة',
  confirmPassword: 'تأكيد كلمة السر الجديدة',
  save: 'حفظ',
  saving: 'جاري الحفظ…',
  passwordLength: 'كلمة السر لازم تكون من ٨ لـ ٧٢ حرف.',
  passwordMismatch: 'كلمتا السر الجديدتان مش متطابقتين.',
  passwordSame: 'كلمة السر الجديدة لازم تختلف عن الحالية.',
  passwordWrong: 'كلمة السر الحالية غير صحيحة.',

  home: 'الرئيسية',
  history: 'السجل',
  account: 'الحساب',
  available: 'متاح لاستلام الطلبات',
  availabilityFailed: 'مقدرناش نغيّر حالتك. جرّب تاني.',
  currentTask: 'مهمتك الحالية',
  noTask: 'مفيش مهمة معاك دلوقتي',
  noTaskHint: 'اتأكد إنك متاح وهتظهر هنا أول ما تتعيّن عليك مهمة.',
  pickup: 'الاستلام من',
  dropoff: 'التسليم إلى',
  call: 'اتصل بالمحل',
  openMap: 'افتح الخريطة',
  pending: 'هيتبعت لما النت يرجع',
  problem: 'مشكلة؟',
  problemTitle: 'إيه المشكلة؟',
  problemHint: 'اكتب السبب (مثلاً: العميل مش موجود أو رفض الاستلام).',
  reasonLabel: 'السبب',
  reasonTooShort: 'اكتب السبب (٣ حروف على الأقل).',
  send: 'ابعت',
  cancel: 'إلغاء',
  taskDone: 'تم تسليم الطلب.',
  taskFailed: 'تم تسجيل المشكلة.',

  noticeConflict: 'حالة المهمة اتغيّرت من الإدارة. عرضنا لك آخر حالة.',
  noticeExpired: 'حدث قديم جداً فاتشال ومتبعتش.',
  noticeGone: 'المهمة دي مش متاحة ليك تاني.',
  dismiss: 'تمام',

  historyEmpty: 'طلباتك اللي وصلتها هتظهر هنا',
  loadMore: 'عرض المزيد',
  loadFailed: 'مقدرناش نحمّل البيانات. اتأكد من النت وجرّب تاني.',
  retry: 'حاول تاني',
  loading: 'جاري التحميل…',

  signOut: 'تسجيل الخروج',
  riderName: 'الاسم',
  updateTitle: 'في تحديث جديد',
  updateBody: 'لازم تحدّث التطبيق عشان تكمّل استخدامه.',
} as const

export const STATUS_LABEL: Record<string, string> = {
  ASSIGNED: 'متعيّنة عليك',
  AT_PICKUP: 'وصلت للمحل',
  PICKED_UP: 'استلمت الطلب',
  AT_DROPOFF: 'وصلت للعميل',
  DELIVERED: 'تم التسليم',
  FAILED: 'مشكلة في التسليم',
  RETURNED: 'مرتجع',
  CANCELLED: 'ملغية',
}

/** The one next-action button per status. */
export const ACTION_LABEL = {
  AT_PICKUP: 'وصلت للمحل',
  PICKED_UP: 'استلمت الطلب',
  AT_DROPOFF: 'وصلت للعميل',
  DELIVERED: 'تم التسليم',
  FAILED: 'مشكلة؟',
} as const

export const SIGN_IN_ERRORS = {
  credentials: 'رقم الموبايل أو كلمة السر غير صحيحة.',
  throttled: 'محاولات كتير. استنى دقيقة وجرّب تاني.',
  network: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.',
  update: 'لازم تحدّث التطبيق عشان تسجّل الدخول.',
  unknown: 'حصلت مشكلة. جرّب تاني.',
} as const
export type SignInFailure = keyof typeof SIGN_IN_ERRORS
