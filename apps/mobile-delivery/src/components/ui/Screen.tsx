import { RefreshControl, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'

/** Themed, scrollable screen body; `edges` leaves out sides a header or tab bar already covers. */
export function Screen({
  children,
  edges = ['bottom'],
  onRefresh,
  refreshing = false,
}: {
  children: React.ReactNode
  edges?: ('top' | 'bottom')[]
  /** Pull-to-refresh, when the screen has something to reload. */
  onRefresh?: () => void
  refreshing?: boolean
}) {
  const { colors } = useTheme()
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
        contentContainerStyle={{ padding: space.lg, gap: space.lg }}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  )
}
