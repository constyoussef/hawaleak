import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native'
import {
  EmptyState as UiEmptyState,
  ErrorState as UiErrorState,
  ListSection,
  Skeleton,
  SkeletonRow as UiSkeletonRow,
  type IconName,
} from '@/components/ui'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Placeholder blocks while a list loads. */
export function SkeletonRow({
  count = 3,
  itemStyle,
}: {
  count?: number
  itemStyle: ViewStyle
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.row}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} width={undefined} height={undefined} style={itemStyle} />
      ))}
    </View>
  )
}

export function EmptyState({
  message,
  icon = 'location-outline',
}: {
  message: string
  icon?: IconName
}) {
  return <UiEmptyState title={message} icon={icon} />
}

/** Shown when the API can't be reached — never replaced by invented data. */
export function ErrorState({
  onRetry,
  message,
}: {
  onRetry: () => void
  message?: string
}) {
  return <UiErrorState onRetry={onRetry} title={message} />
}

/** First load of a screen of rows or fields: skeleton rows, not a spinner. */
export function ScreenSkeleton({ rows = 4 }: { rows?: number }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View testID="screen-skeleton" style={styles.skeleton}>
      <Skeleton width="55%" height={22} />
      <ListSection>
        {Array.from({ length: rows }).map((_, i) => (
          <UiSkeletonRow key={i} />
        ))}
      </ListSection>
    </View>
  )
}

export function LoadingState() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.brandText} />
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: space.md,
      paddingHorizontal: space.lg,
    },
    skeleton: { padding: space.lg, gap: space.lg },
    center: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingVertical: space.xxl,
      paddingHorizontal: space.lg,
    },
  })
