import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { IconName } from './CategoryIcon'
import { Text, type TextColor } from './Text'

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

/** Inline notice, full width: info on infoSoft, warning on closingSoonSoft, offline on surface2. Icon in the matching status colour. */
export function Banner({ variant = 'info', message, action }: BannerProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const warn = variant === 'warning'
  const offline = variant === 'offline'
  const tone: TextColor = warn ? 'closingSoon' : offline ? 'ink2' : 'info'
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, warn ? styles.warn : offline ? styles.offline : styles.info]}
    >
      <Ionicons name={ICON[variant]} size={20} color={colors[tone]} />
      <Text variant="bodySmall" style={styles.message}>
        {message}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={12} style={styles.action}>
          <Text variant="label" color={offline ? 'brandText' : tone}>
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
      alignSelf: 'stretch',
      gap: space.md,
      padding: space.md,
      borderRadius: radius.md,
    },
    info: { backgroundColor: t.colors.infoSoft },
    warn: { backgroundColor: t.colors.closingSoonSoft },
    offline: { backgroundColor: t.colors.surface2 },
    message: { flex: 1 },
    action: { minHeight: 44, justifyContent: 'center' },
  })
