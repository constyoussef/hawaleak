import { Children, Fragment, type ReactNode } from 'react'
import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { CategoryIcon, type IconName } from './CategoryIcon'
import { Text } from './Text'
import { usePress } from './usePress'

export interface ListRowProps {
  title: string
  subtitle?: string | ReactNode
  /** Leading icon glyph (tinted by `colorKey`). */
  icon?: IconName
  colorKey?: string
  /** Custom leading node; wins over `icon`. */
  leading?: ReactNode
  /** Rendered at the end of the title line (e.g. a distance numeral). */
  titleEnd?: ReactNode
  /** Trailing value text. */
  value?: string
  chevron?: boolean
  /** Custom trailing node. */
  trailing?: ReactNode
  onPress?: () => void
  dimmed?: boolean
  /** Place rows: 84 minimum instead of 64. */
  tall?: boolean
  /** Settings rows: 52 minimum instead of 64. */
  compact?: boolean
  accessibilityLabel?: string
  /** Destructive action (sign out): the title takes the danger colour. */
  destructive?: boolean
}

/** One row of a ListSection: min 64 (place rows 84). Pressable only when `onPress` is given. */
export function ListRow({
  title,
  subtitle,
  icon,
  colorKey,
  leading,
  titleEnd,
  value,
  chevron = false,
  trailing,
  onPress,
  dimmed = false,
  tall = false,
  compact = false,
  accessibilityLabel,
  destructive = false,
}: ListRowProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { pressed, handlers } = usePress()
  const lead = leading ?? (icon ? <CategoryIcon icon={icon} colorKey={colorKey} size={40} /> : null)
  const body = (
    <>
      {lead}
      <View style={styles.texts}>
        {titleEnd ? (
          <View style={styles.titleLine}>
            <Text variant="headline" color={destructive ? 'danger' : 'ink'} numberOfLines={1} style={styles.titleText}>
              {title}
            </Text>
            <View testID="list-title-end" style={styles.titleEnd}>
              {titleEnd}
            </View>
          </View>
        ) : (
          <Text variant="headline" color={destructive ? 'danger' : 'ink'} numberOfLines={1}>
            {title}
          </Text>
        )}
        {typeof subtitle === 'string' ? (
          <Text variant="caption" color="ink2" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {value ? (
        <Text variant="callout" color="ink2" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {chevron ? (
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.ink3}
        />
      ) : null}
    </>
  )
  const rowStyle = [
    styles.row,
    tall && styles.tall,
    compact && styles.compact,
    dimmed && styles.dimmed,
  ]
  if (!onPress) return <View style={rowStyle}>{body}</View>
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      {...handlers}
      style={[...rowStyle, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  )
}

export interface ListSectionProps {
  header?: string
  footer?: string
  children: ReactNode
}

/** Grouped list on the canvas: no surface, no radius; 1px separator hairlines between rows (not above the first). */
export function ListSection({ header, footer, children }: ListSectionProps) {
  const styles = useThemedStyles(makeStyles)
  const rows = Children.toArray(children)
  return (
    <View style={styles.section}>
      {header ? (
        <Text variant="label" color="ink2" style={styles.header}>
          {header}
        </Text>
      ) : null}
      <View>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View testID="list-separator" style={styles.separator} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? (
        <Text variant="caption" color="ink2" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    section: { gap: space.sm },
    header: { paddingHorizontal: space.lg },
    footer: { paddingHorizontal: space.lg },
    separator: { height: 1, backgroundColor: t.colors.separator },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    tall: { minHeight: 84 },
    compact: { minHeight: 52, paddingVertical: space.sm },
    dimmed: { opacity: 0.6 },
    pressed: { backgroundColor: t.colors.surface2 },
    titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
    titleText: { flex: 1 },
    titleEnd: { flexShrink: 0 },
    texts: { flex: 1, gap: space.hair },
    value: { flexShrink: 1, maxWidth: '45%' },
  })
