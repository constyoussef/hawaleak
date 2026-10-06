import { useCallback } from 'react'
import { useFocusEffect } from 'expo-router'
import { setStatusBarStyle } from 'expo-status-bar'
import { useTheme } from './ThemeProvider'

/**
 * Full-screen media (reels, place hero) is always dark, so the status bar
 * needs light content there even in light mode. Restores the themed style
 * when the screen loses focus.
 */
export function useMediaStatusBar() {
  const { scheme } = useTheme()
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light')
      return () => setStatusBarStyle(scheme === 'dark' ? 'light' : 'dark')
    }, [scheme]),
  )
}
