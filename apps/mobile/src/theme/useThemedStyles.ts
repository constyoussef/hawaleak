import { useMemo } from 'react'
import { useTheme } from './ThemeProvider'
import type { Theme } from './tokens'

/**
 * The one styling pattern for themed components:
 *
 *   const makeStyles = (t: Theme) =>
 *     StyleSheet.create({ title: { color: t.colors.ink } })
 *   ...
 *   const styles = useThemedStyles(makeStyles)
 *
 * Define `makeStyles` at module level so it only recomputes when the
 * scheme changes. No color literals in components — use tokens.
 */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme()
  return useMemo(() => factory(theme), [factory, theme])
}
