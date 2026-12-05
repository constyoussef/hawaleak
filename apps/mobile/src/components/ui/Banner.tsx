import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { IconName } from './CategoryIcon'
import { Text } from './Text'

export type BannerVariant = 'info' | 'offline' | 'warning'

export interface BannerProps {
  variant?: BannerVariant
  message: string
  action?: { label: string; onPress: () => void }
}

const ICON: Record<BannerVariant, IconName> = {
  info: 'information-circle',
  offline: 'cloud-offline-outline',
  warning: 'alert-circle',
}

/** Inline notice: info and offline sit on infoSoft, warning on closingSoonSoft. */
export function Banner({ variant = 'info', message, action }: BannerProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const warn = variant === 'warning'
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, warn ? styles.warn : styles.info]}
    >
      <Ionicons name={ICON[variant]} size={20} color={warn ? colors.closingSoon : colors.info} />
      <Text variant="callout" style={styles.message}>
        {message}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8}>
          <Text variant="label" color={warn ? 'closingSoon' : 'info'}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.md,
      borderRadius: radius.md,
    },
    info: { backgroundColor: t.colors.infoSoft },
    warn: { backgroundColor: t.colors.closingSoonSoft },
    message: { flex: 1 },
  })
