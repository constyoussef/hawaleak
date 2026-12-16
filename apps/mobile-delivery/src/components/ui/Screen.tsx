import { RefreshControl, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'
import { Backdrop } from './Backdrop'

/**
 * Themed, scrollable screen body. `footer` pins the one primary action to the
 * bottom, outside the scroll (the rider's thumb always finds it).
 */
export function Screen({
  children,
  footer,
  edges = ['top', 'bottom'],
  onRefresh,
  refreshing = false,
}: {
  children: React.ReactNode
  footer?: React.ReactNode
  edges?: ('top' | 'bottom')[]
  /** Pull-to-refresh, when the screen has something to reload. */
  onRefresh?: () => void
  refreshing?: boolean
}) {
  const { colors } = useTheme()
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <Backdrop />
      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandText} /> : undefined}
        contentContainerStyle={{ padding: space.xl, gap: space.lg, flexGrow: 1 }}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.lg, gap: space.sm }}>
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  )
}
