import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { Button } from './Button'
import type { IconName } from './CategoryIcon'
import { Text } from './Text'

export interface EmptyStateProps {
  title: string
  helper?: string
  icon?: IconName
  action?: { label: string; onPress: () => void }
}

/** Nothing here yet: icon, title, helper text and an optional action, on surface2. */
export function EmptyState({
  title,
  helper,
  icon = 'file-tray-outline',
  action,
}: EmptyStateProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.box}>
      <Ionicons name={icon} size={32} color={colors.ink3} />
      <Text variant="headline" style={styles.center}>
        {title}
      </Text>
      {helper ? (
        <Text variant="callout" color="ink2" style={styles.center}>
          {helper}
        </Text>
      ) : null}
      {action ? <Button label={action.label} variant="secondary" onPress={action.onPress} /> : null}
    </View>
  )
}

export interface ErrorStateProps {
  onRetry: () => void
  title?: string
  helper?: string
  retryLabel?: string
}

/** Shown when the API can't be reached; never replaced by invented data. */
export function ErrorState({
  onRetry,
  title = 'تعذر تحميل البيانات',
  helper,
  retryLabel = 'إعادة المحاولة',
}: ErrorStateProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.box}>
      <Ionicons name="cloud-offline-outline" size={32} color={colors.ink3} />
      <Text variant="headline" style={styles.center}>
        {title}
      </Text>
      {helper ? (
        <Text variant="callout" color="ink2" style={styles.center}>
          {helper}
        </Text>
      ) : null}
      <Button label={retryLabel} variant="secondary" icon="refresh" onPress={onRetry} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    box: {
      alignItems: 'center',
      gap: space.sm,
      padding: space.xxl,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface2,
    },
    center: { textAlign: 'center' },
  })
