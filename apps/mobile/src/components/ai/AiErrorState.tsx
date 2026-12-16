import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { ErrorState, Text } from '@/components/ui'
import { ai, aiKey } from '@/i18n/ai'
import { space, useTheme } from '@/theme'

const CANCELLED = 'ai.error.cancelled'

export interface AiErrorStateProps {
  errorKey: string
  retryable: boolean
  onRetry?: () => void
}

/** `run.failed`. A cancelled run is a quiet "stopped" row, never an error banner. */
export function AiErrorState({
  errorKey,
  retryable,
  onRetry,
}: AiErrorStateProps) {
  const { colors } = useTheme()
  if (errorKey === CANCELLED) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.stopped}>
        <Ionicons name="stop-circle-outline" size={18} color={colors.ink3} />
        <Text variant="bodySmall" color="ink3">
          {aiKey(errorKey)}
        </Text>
      </View>
    )
  }
  return (
    <ErrorState
      title={aiKey(errorKey)}
      retryLabel={ai.retry}
      onRetry={() => (retryable ? onRetry?.() : undefined)}
    />
  )
}

const styles = StyleSheet.create({
  stopped: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
  },
})
