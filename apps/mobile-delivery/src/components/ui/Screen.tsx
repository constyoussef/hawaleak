import { ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'

/** Themed, scrollable screen body; `edges` leaves out sides a header or tab bar already covers. */
export function Screen({
  children,
  edges = ['bottom'],
}: {
  children: React.ReactNode
  edges?: ('top' | 'bottom')[]
}) {
  const { colors } = useTheme()
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }}>{children}</ScrollView>
    </SafeAreaView>
  )
}
