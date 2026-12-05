import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { I18nManager } from 'react-native'
import { AppText, type IconName } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

export interface ContextCardProps {
  icon: IconName
  title: string
  caption: string
  onPress: () => void
}

/** Home's one time-aware card: a soft "open" panel with a round icon, headline, caption and chevron. */
export function ContextCard({ icon, title, caption, onPress }: ContextCardProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${caption}`}
      onPress={onPress}
      style={styles.card}
    >
      <View style={styles.disc}>
        <Ionicons name={icon} size={22} color={colors.open} />
      </View>
      <View style={styles.texts}>
        <AppText variant="headline" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" color="ink2" numberOfLines={1}>
          {caption}
        </AppText>
      </View>
      <Ionicons
        name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={colors.ink2}
      />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 72,
      padding: space.md,
      borderRadius: radius.md,
      backgroundColor: t.colors.openSoft,
    },
    disc: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
    },
    texts: { flex: 1, gap: space.hair },
  })
