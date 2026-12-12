import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'
import { BusinessSwitcher } from './BusinessSwitcher'

/** Top bar of the signed-in app: the business switcher placeholder. */
export function AppHeader() {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View
      style={{
        paddingTop: insets.top + space.sm,
        paddingBottom: space.md,
        paddingHorizontal: space.lg,
        backgroundColor: colors.canvas,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <BusinessSwitcher />
    </View>
  )
}
