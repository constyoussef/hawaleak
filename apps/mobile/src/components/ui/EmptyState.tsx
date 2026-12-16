import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useUiStrings } from '@/i18n/ui'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Arc } from './Arc'
import { Button } from './Button'
import type { IconName } from './CategoryIcon'
import { Text } from './Text'

export interface EmptyStateProps {
  title: string
  helper?: string
  icon?: IconName
  action?: { label: string; onPress: () => void }
}

/**
 * Nothing here yet: a centred graphic, title, helper text and one optional
 * action. The graphic is the Mada arc with the peach dot; pass `icon` only
 * when a specific glyph says more than the motif does.
 */
export function EmptyState({
  title,
  helper,
  icon,
  action,
}: EmptyStateProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.box}>
      {icon ? (
        <Ionicons name={icon} size={40} color={colors.ink3} />
      ) : (
        <Arc size={56} dot={12} />
      )}
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      {helper ? (
        <Text variant="body" color="ink2" style={styles.center}>
          {helper}
        </Text>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  )
}

export interface ErrorStateProps {
  onRetry: () => void
  title?: string
  helper?: string
  retryLabel?: string
}

/** Shown when the API can't be reached; never replaced by invented data. Announced as an alert. */
export function ErrorState({
  onRetry,
  title,
  helper,
  retryLabel,
}: ErrorStateProps) {
  const { colors } = useTheme()
  const ui = useUiStrings()
  const styles = useThemedStyles(makeStyles)
  return (
    <View accessibilityRole="alert" style={styles.box}>
      <View style={styles.disc}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
      </View>
      <Text variant="heading" style={styles.center}>
        {title ?? ui.errorTitle}
      </Text>
      {helper ? (
        <Text variant="body" color="ink2" style={styles.center}>
          {helper}
        </Text>
      ) : null}
      <View style={styles.action}>
        <Button label={retryLabel ?? ui.errorRetry} variant="secondary" icon="refresh" onPress={onRetry} />
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.xxl,
      paddingVertical: space.xxxl,
    },
    disc: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.dangerSoft,
    },
    center: { textAlign: 'center' },
    action: { marginTop: space.sm },
  })
