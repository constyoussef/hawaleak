import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

/** Flat placeholder blocks while a list loads (content layer: no glass). */
export function SkeletonRow({ count = 3, itemStyle }: { count?: number; itemStyle: ViewStyle }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.row}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.block, itemStyle]} />
      ))}
    </View>
  )
}

export function EmptyState({ message, icon = 'location-outline' }: { message: string; icon?: string }) {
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
export function ErrorState({ onRetry, message = 'تعذر تحميل البيانات' }: { onRetry: () => void; message?: string }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={28} color={colors.ink3} />
      <Text style={styles.message}>{message}</Text>
      <TouchableOpacity style={styles.retry} onPress={onRetry} activeOpacity={0.8}>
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
      gap: 12,
      paddingHorizontal: 16,
    },
    block: {
      backgroundColor: t.colors.surface2,
      borderRadius: 18,
      opacity: 0.7,
    },
    center: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 24,
      paddingHorizontal: 16,
    },
    message: {
      color: t.colors.ink2,
      fontSize: 13,
      textAlign: 'center',
    },
    retry: {
      marginTop: 4,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 16,
      backgroundColor: t.colors.brand,
    },
    retryText: {
      color: t.colors.onBrand,
      fontSize: 13,
      fontWeight: '700',
    },
  })
