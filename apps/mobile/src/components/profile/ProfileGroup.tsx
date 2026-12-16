import { Children, Fragment, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/ui'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/**
 * An account-tab section: a quiet heading over one grouped card. Rows inside
 * are separated by hairlines; pass `bare` for content that is not a list of rows.
 */
export function ProfileGroup({
  title,
  children,
  footer,
  bare = false,
}: {
  title?: string
  children: ReactNode
  footer?: string
  bare?: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const rows = Children.toArray(children)
  return (
    <View style={styles.group}>
      {title ? (
        <AppText variant="label" color="ink2" accessibilityRole="header" style={styles.heading}>
          {title}
        </AppText>
      ) : null}
      {bare ? (
        children
      ) : (
        <View style={styles.card}>
          {rows.map((row, i) => (
            <Fragment key={i}>
              {i > 0 ? <View testID="group-separator" style={styles.separator} /> : null}
              {row}
            </Fragment>
          ))}
        </View>
      )}
      {footer ? (
        <AppText variant="caption" color="ink2" style={styles.footer}>
          {footer}
        </AppText>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    group: { gap: space.sm },
    heading: { paddingHorizontal: space.xs },
    footer: { paddingHorizontal: space.xs },
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: t.colors.separator,
      overflow: 'hidden',
    },
    separator: { height: 1, marginStart: space.lg + 36 + space.md, backgroundColor: t.colors.separator },
  })
