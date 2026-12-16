import {
  createCatalogue,
  defineLocale,
  defineSource,
  useLocale,
  type LocaleCode,
} from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'

/** Team tab, invite and member sheets, and team/profile error messages (ADR-061 P3b-2). */
export const ar = defineSource({
  text: {
    title: 'الفريق',
    me: 'أنت',
    allBranches: 'كل الفروع',
    invite: 'دعوة عضو جديد',
    empty: 'مفيش أعضاء ظاهرين',
    loadError: 'مقدرناش نحمّل الفريق',
    retry: 'حاول تاني',
    viewerOnly: 'قايمة الفريق بتظهر لصاحب النشاط والمدير بس.',
    stale: 'القائمة اتغيرت، حدّث',
    refresh: 'تحديث',
    forbidden: 'مش مسموح ليك بالعملية دي.',
    gone: 'العضو أو النشاط مش موجود. حدّث القائمة.',
    ownerCannotLeave:
      'صاحب النشاط مينفعش يسيب النشاط أو يتشال. لازم تنقل الملكية الأول.',
    network: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.',
    unknown: 'حصلت مشكلة. جرّب تاني.',
    businessStale: 'النشاط اتغير. حدّث وجرّب تاني.',
    tooMany: 'محاولات كتير. استنى دقيقة وجرّب تاني.',
    inviteRole: 'الصلاحية',
    inviteBranches: 'الفروع (اختياري)',
    inviteBranchesHint: 'لو مخترتش فرع، العضو هيشوف كل الفروع.',
    inviteCreate: 'اعمل كود الدعوة',
    inviteTitle: 'دعوة عضو جديد',
    codeTitle: 'كود الدعوة',
    codeOnce: 'الكود ده بيظهر مرة واحدة بس. انسخه أو ابعته دلوقتي.',
    codeExpiry: 'صالح 7 أيام ويتستخدم مرة واحدة.',
    share: 'مشاركة',
    whatsapp: 'ابعت على واتساب',
    done: 'تمام',
    editMember: 'تعديل العضو',
    save: 'حفظ',
    remove: 'إزالة من الفريق',
    removeTitle: 'إزالة العضو',
    removeConfirm: 'إزالة',
  },
  removeMessage:
    'هتشيل العضو {phone} من الفريق. هيفقد الوصول للنشاط فوراً، وتقدر تدعوه تاني بكود جديد.',
  listSeparator: '، ',
  roles: {
    OWNER: 'صاحب النشاط',
    ADMIN: 'مدير',
    BRANCH_MANAGER: 'مدير فرع',
    EDITOR: 'محرّر',
    STAFF: 'موظف',
    VIEWER: 'مشاهدة فقط',
  },
  invite: {
    intro: 'اتدعيت تنضم لفريق «{business}» على حواليك بيزنس بصلاحية {role}.',
    code: 'كود الدعوة: {code}',
    steps:
      'الخطوات: نزّل تطبيق «حواليك بيزنس»، واختار «عندي كود دعوة»، وادخل الكود ورقم موبايلك وكلمة سر.',
    expiry: 'الكود صالح 7 أيام ويتستخدم مرة واحدة.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  text: {
    title: 'Team',
    me: 'You',
    allBranches: 'All branches',
    invite: 'Invite a new member',
    empty: 'No members to show',
    loadError: 'Could not load the team',
    retry: 'Try again',
    viewerOnly:
      'The team list is visible to the business owner and admins only.',
    stale: 'The list has changed, refresh',
    refresh: 'Refresh',
    forbidden: 'You are not allowed to do this.',
    gone: 'This member or business no longer exists. Refresh the list.',
    ownerCannotLeave:
      'The owner cannot leave or be removed. Transfer ownership first.',
    network: 'No internet connection. Check your network and try again.',
    unknown: 'Something went wrong. Try again.',
    businessStale: 'The business has changed. Refresh and try again.',
    tooMany: 'Too many attempts. Wait a minute and try again.',
    inviteRole: 'Role',
    inviteBranches: 'Branches (optional)',
    inviteBranchesHint: 'If you pick no branch, the member sees every branch.',
    inviteCreate: 'Create invite code',
    inviteTitle: 'Invite a new member',
    codeTitle: 'Invite code',
    codeOnce: 'This code is shown only once. Copy or send it now.',
    codeExpiry: 'Valid for 7 days, single use.',
    share: 'Share',
    whatsapp: 'Send on WhatsApp',
    done: 'Done',
    editMember: 'Edit member',
    save: 'Save',
    remove: 'Remove from team',
    removeTitle: 'Remove member',
    removeConfirm: 'Remove',
  },
  removeMessage:
    'You are removing {phone} from the team. They lose access to the business right away; you can invite them again with a new code.',
  listSeparator: ', ',
  roles: {
    OWNER: 'Owner',
    ADMIN: 'Admin',
    BRANCH_MANAGER: 'Branch manager',
    EDITOR: 'Editor',
    STAFF: 'Staff',
    VIEWER: 'View only',
  },
  invite: {
    intro:
      'You have been invited to join the «{business}» team on Hawaleak Business as {role}.',
    code: 'Invite code: {code}',
    steps:
      'Steps: install the «Hawaleak Business» app, choose «I have an invite code», then enter the code, your phone number and a password.',
    expiry: 'The code is valid for 7 days and can be used once.',
  },
})

export const teamCatalogue = createCatalogue(ar, { en })

export function getTeam(
  locale: LocaleCode = useLanguageStore.getState().language,
) {
  return teamCatalogue.bind(locale)
}

export function useTeam() {
  const { locale } = useLocale()
  return teamCatalogue.bind(locale)
}
