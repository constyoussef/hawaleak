import { type ViewProps } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Screen container that is safe on both platforms:
 * - top padding comes from the root insets;
 * - with `bottom`, the bottom edge uses the native SafeAreaView inset.
 */
export function ScreenSafeArea({
  bottom = false,
  style,
  ...props
}: ViewProps & { bottom?: boolean }) {
  const insets = useSafeAreaInsets()
  return (
    <SafeAreaView
      edges={bottom ? ['bottom'] : []}
      style={[{ flex: 1, paddingTop: insets.top }, style]}
      {...props}
    />
  )
}
