import { type ViewProps } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Screen container that is safe on both platforms inside native tabs:
 * - top padding comes from the root insets (the native SafeAreaView reports
 *   0 for the status bar inside Android's native tab container);
 * - with `bottom`, the bottom edge uses the native view, whose inset
 *   includes iOS 26's floating glass tab bar.
 */
export function ScreenSafeArea({ bottom = false, style, ...props }: ViewProps & { bottom?: boolean }) {
  const insets = useSafeAreaInsets()
  return (
    <SafeAreaView
      edges={bottom ? ['bottom'] : []}
      style={[{ flex: 1, paddingTop: insets.top }, style]}
      {...props}
    />
  )
}
