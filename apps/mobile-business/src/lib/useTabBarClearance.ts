import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '@/theme'

/** Height of the floating tab bar (see the tabs layout) and the gap under it. */
const TAB_BAR_HEIGHT = 68
const TAB_BAR_MARGIN = 10

/** Bottom padding a tab screen needs so its last content clears the floating tab bar. */
export function useTabBarClearance(): number {
  const { bottom } = useSafeAreaInsets()
  return TAB_BAR_HEIGHT + TAB_BAR_MARGIN + bottom + space.lg
}
