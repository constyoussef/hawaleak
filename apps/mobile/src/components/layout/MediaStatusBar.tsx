import { useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'

/**
 * Full-screen media (reels, place hero) is always dark, so the status bar
 * needs light content there even in light mode. Mounted only while the
 * screen is focused: StatusBar components stack, so this one wins over the
 * root's themed bar and unmounting restores it. (An imperative
 * setStatusBarStyle gets overridden by the root component's next render.)
 */
export function MediaStatusBar() {
  const focused = useIsFocused()
  return focused ? <StatusBar style="light" /> : null
}
