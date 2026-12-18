import { useLocale, type LocaleCode } from '@hawaleak/i18n'
import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText } from '@/components/ui'
import { accountIn } from '@/i18n/account'
import { useUiStrings } from '@/i18n/ui'
import { ltr } from '@/lib/buildInfo'
import {
  isClaimant,
  isOwner,
  isStaff,
  useAuthStore,
  type AuthUser,
} from '@/store/useAuthStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

interface Identity {
  title: string
  /** Isolated LTR text (phone or email). */
  ltrTitle: boolean
  chip: string | null
  /** Initial letter, or null to show a person glyph. */
  initial: string | null
  /** Honest note for a guest; null when signed in. */
  note: string | null
}

/** What the header shows for each kind of session (no invented data). Exported for tests. */
export function identityFor(user: AuthUser | null, locale: LocaleCode = 'ar'): Identity {
  const s = accountIn(locale).header
  if (isStaff(user)) {
    const email = user!.email ?? ''
    return {
      title: email || s.fallbackName,
      ltrTitle: !!email,
      chip: s.staffChip,
      initial: email.charAt(0).toUpperCase() || null,
      note: null,
    }
  }
  if (isOwner(user) || isClaimant(user)) {
    return {
      title: user!.phone ?? s.fallbackName,
      ltrTitle: !!user!.phone,
      chip: isOwner(user) ? s.ownerChip : s.claimantChip,
      initial: null,
      note: null,
    }
  }
  return { title: s.guestName, ltrTitle: false, chip: null, initial: null, note: s.guestNote }
}

/** Compact top of the account tab: avatar, who is signed in (or an honest guest state), role chip. */
export function ProfileHeader() {
  const user = useAuthStore((s) => s.user)
  const ui = useUiStrings()
  const { locale } = useLocale()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const id = identityFor(user, locale)
  const signedIn = !!user
  const label = [id.title, id.chip, id.note].filter(Boolean).join(ui.commaSeparator)

  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={label}>
      <View style={[styles.avatar, signedIn ? styles.avatarIn : styles.avatarGuest]}>
        {id.initial ? (
          <AppText variant="heading" color="brandText" style={styles.initial}>
            {id.initial}
          </AppText>
        ) : (
          <Ionicons
            name={signedIn ? 'person' : 'person-outline'}
            size={24}
            color={signedIn ? colors.brandText : colors.ink2}
          />
        )}
      </View>
      <View style={styles.texts}>
        <AppText variant="headline" numberOfLines={1} style={styles.title}>
          {id.ltrTitle ? ltr(id.title) : id.title}
        </AppText>
        {id.note ? (
          <AppText variant="caption" color="ink2">
            {id.note}
          </AppText>
        ) : null}
        {id.chip ? (
          <View style={styles.chip}>
            <AppText variant="micro" color="brandText">
              {id.chip}
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarIn: { backgroundColor: t.colors.brandSoft },
    avatarGuest: { backgroundColor: t.colors.brandSoft },
    initial: { textAlign: 'center' },
    texts: { flex: 1, gap: space.xs, alignItems: 'flex-start' },
    title: { alignSelf: 'stretch' },
    chip: {
      paddingHorizontal: space.sm,
      paddingVertical: space.hair,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brandSoft,
    },
  })
