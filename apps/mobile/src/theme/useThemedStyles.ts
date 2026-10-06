import { useMemo } from 'react'
import { StyleSheet } from 'react-native'
import { useTheme } from './ThemeProvider'
import type { Theme } from './tokens'

/**
 * The one styling pattern for themed components:
 *
 *   const makeStyles = (t: Theme) => ({ title: { color: t.colors.ink } })
 *   const styles = useThemedStyles(makeStyles)
 *
 * Define `makeStyles` at module level so the memo only recomputes when
 * the scheme changes.
 */
export function useThemedStyles<T extends StyleSheet.NamedStyles<T>>(
  factory: (theme: Theme) => T,
): T {
  const theme = useTheme()
  return useMemo(() => StyleSheet.create(factory(theme)), [factory, theme])
}
