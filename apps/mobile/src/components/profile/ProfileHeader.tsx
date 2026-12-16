import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText, Arc } from '@/components/ui'
import { ltr } from '@/lib/buildInfo'
import {
  isClaimant,
  isOwner,
  isStaff,
  useAuthStore,
  type AuthUser,
} from '@/store/useAuthStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

export const TAGLINE = 'دليلك لكل اللي حواليك'

interface Identity {
  title: string
  /** Isolated LTR text (phone or email); null for the app identity. */
  ltrTitle: boolean
  chip: string | null
  /** Initial letter, or null to show a person glyph. */
  initial: string | null
  subtitle: string | null
}

/** What the header shows for each kind of session. Exported for tests. */
export function identityFor(user: AuthUser | null): Identity {
  if (isStaff(user)) {
    const email = user!.email ?? ''
    return {
      title: email,
      ltrTitle: true,
      chip: 'فريق العمل',
      initial: email.charAt(0).toUpperCase() || null,
      subtitle: null,
    }
  }
  if (isOwner(user) || isClaimant(user)) {
    return {
      title: user!.phone ?? 'حسابي',
      ltrTitle: !!user!.phone,
      chip: isOwner(user) ? 'صاحب مكان' : 'طلب ملكية',
      initial: null,
      subtitle: null,
    }
  }
  return {
    title: 'حواليك',
    ltrTitle: false,
    chip: null,
    initial: 'ح',
    subtitle: TAGLINE,
  }
}

/** Top card of the account tab: avatar disc + who is signed in (or the app identity). */
export function ProfileHeader() {
  const user = useAuthStore((s) => s.user)
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const id = identityFor(user)
  const label = [id.title, id.chip, id.subtitle].filter(Boolean).join('، ')

  return (
    <View style={styles.card}>
      <View pointerEvents="none" style={styles.arc}>
        <Arc size={120} thickness={4} color="brand" opacity={0.35} rotate={-30} />
      </View>
      <View
        style={styles.row}
        accessible
        accessibilityRole="header"
        accessibilityLabel={label}
      >
        <View style={styles.avatar}>
          {id.initial ? (
            <AppText variant="heading" color="onBrand" style={styles.initial}>
              {id.initial}
            </AppText>
          ) : (
            <Ionicons name="person" size={26} color={colors.onBrand} />
          )}
        </View>
        <View style={styles.texts}>
          <AppText variant="headline" numberOfLines={1} style={styles.title}>
            {id.ltrTitle ? ltr(id.title) : id.title}
          </AppText>
          {id.subtitle ? (
            <AppText variant="caption" color="ink2">
              {id.subtitle}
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
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      padding: space.xl,
      borderRadius: radius.xl,
      backgroundColor: t.colors.brandSoft,
      overflow: 'hidden',
    },
    arc: { position: 'absolute', bottom: -60, start: -30 },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    avatar: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brand,
    },
    initial: { textAlign: 'center' },
    texts: { flex: 1, gap: space.xs, alignItems: 'flex-start' },
    title: { alignSelf: 'stretch' },
    chip: {
      paddingHorizontal: space.sm,
      paddingVertical: space.hair,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
    },
  })
