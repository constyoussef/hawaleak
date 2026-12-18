import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { usePlaceStrings } from '@/i18n/place'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

type Icon = keyof typeof Ionicons.glyphMap

/** One true fact of a place: an icon, what it is, and (optionally) its value ("Wait: under 15 minutes"). */
export interface DetailItem {
  key: string
  icon: Icon
  label: string
  value?: string
}

/** A run of facts, with an optional small title ("Services"). */
export interface DetailGroup {
  key: string
  title?: string
  items: DetailItem[]
}

/** The category colours a row's icon takes (`Tint` fits). */
export interface DetailTint {
  fg: string
  soft: string
}

/** Splits "label: value" (the way attribute chips come) into its two halves. */
export function splitDetail(text: string): { label: string; value?: string } {
  const at = text.indexOf(': ')
  return at > 0 ? { label: text.slice(0, at), value: text.slice(at + 2) } : { label: text }
}

/**
 * «التفاصيل»: the category's facts as grouped icon rows (icon in the category
 * tint). Empty groups are dropped and nothing renders without any fact.
 */
export function DetailsSection({ groups, tint }: { groups: DetailGroup[]; tint: DetailTint }) {
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const shown = groups.filter((g) => g.items.length > 0)
  if (shown.length === 0) return null
  return (
    <View testID="place-details" style={styles.section}>
      <Text variant="sectionHeading" accessibilityRole="header">
        {t.detailsHeading}
      </Text>
      {shown.map((g) => (
        <View key={g.key} style={styles.group}>
          {g.title ? (
            <Text variant="label" color="ink2">
              {g.title}
            </Text>
          ) : null}
          <View style={styles.card}>
            {g.items.map((item, i) => (
              <View
                key={item.key}
                accessible
                accessibilityLabel={item.value ? `${item.label}: ${item.value}` : item.label}
                style={[styles.row, i > 0 && styles.rule]}
              >
                <View style={[styles.icon, { backgroundColor: tint.soft }]}>
                  <Ionicons name={item.icon} size={18} color={tint.fg} />
                </View>
                <Text variant="body" style={styles.label}>
                  {item.label}
                </Text>
                {item.value ? (
                  <Text variant="body" color="ink2" style={styles.value}>
                    {item.value}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    section: { gap: space.md },
    group: { gap: space.xs },
    card: {
      backgroundColor: t.colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: t.colors.separator,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 52,
      paddingVertical: space.sm,
      paddingHorizontal: space.md,
    },
    rule: { borderTopWidth: 1, borderTopColor: t.colors.separator },
    icon: {
      width: 32,
      height: 32,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: { flex: 1 },
    value: { flexShrink: 1, maxWidth: '50%' },
  })
