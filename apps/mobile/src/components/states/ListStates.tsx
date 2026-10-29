import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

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
        <View key={i} style={[styles.block, itemStyle]} />
      ))}
    </View>
  )
}

export function EmptyState({
  message,
  icon = 'location-outline',
}: {
  message: string
  icon?: string
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.center}>
      <Ionicons name={icon as any} size={28} color={colors.ink3} />
      <Text style={styles.message}>{message}</Text>
    </View>
  )
}

/** Shown when the API can't be reached — never replaced by invented data. */
export function ErrorState({
  onRetry,
  message = 'تعذر تحميل البيانات',
}: {
  onRetry: () => void
  message?: string
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={28} color={colors.ink3} />
      <Text style={styles.message}>{message}</Text>
      <TouchableOpacity
        style={styles.retry}
        onPress={onRetry}
        activeOpacity={0.8}
      >
        <Text style={styles.retryText}>إعادة المحاولة</Text>
      </TouchableOpacity>
    </View>
  )
}

export function LoadingState() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accent} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: space.md,
      paddingHorizontal: space.lg,
    },
    block: {
      backgroundColor: t.colors.surface2,
      borderRadius: radius.lg,
      opacity: 0.7,
    },
    center: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingVertical: space.xxl,
      paddingHorizontal: space.lg,
    },
    message: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 13,
      textAlign: 'center',
    },
    retry: {
      marginTop: space.xs,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
    },
    retryText: {
      color: t.colors.onBrand,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
  })
