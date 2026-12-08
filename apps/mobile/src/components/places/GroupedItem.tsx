import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/**
 * One row of a virtualised list that should read as an inset-grouped
 * section (same look as `ListSection`): surface background, rounded first
 * and last rows, 1px separators between rows.
 */
export function GroupedItem({
  index,
  count,
  children,
}: {
  index: number
  count: number
  children: ReactNode
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View
      style={[
        styles.item,
        index === 0 && styles.first,
        index === count - 1 && styles.last,
      ]}
    >
      {index > 0 ? <View testID="list-separator" style={styles.separator} /> : null}
      {children}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    item: { backgroundColor: t.colors.surface, overflow: 'hidden' },
    first: {
      borderTopStartRadius: radius.md,
      borderTopEndRadius: radius.md,
    },
    last: {
      borderBottomStartRadius: radius.md,
      borderBottomEndRadius: radius.md,
    },
    separator: {
      height: 1,
      backgroundColor: t.colors.separator,
      marginHorizontal: space.lg,
    },
  })
