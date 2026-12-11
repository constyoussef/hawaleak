import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useThemedStyles, type Theme } from '@/theme'

/**
 * One row of a virtualised list that should read like `ListSection`: rows
 * sit directly on the canvas (no surface, no radius) with a 1px separator
 * hairline between them, never above the first. `count` is kept so callers
 * stay unchanged.
 */
export function GroupedItem({
  index,
  children,
}: {
  index: number
  count?: number
  children: ReactNode
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View>
      {index > 0 ? (
        <View testID="list-separator" style={styles.separator} />
      ) : null}
      {children}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    separator: { height: 1, backgroundColor: t.colors.separator },
  })
