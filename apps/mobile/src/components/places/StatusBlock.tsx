import { StyleSheet, View } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { AppText, Numeral, type TextColor } from '@/components/ui'
import { distanceParts, formatDistance, statusHeadline } from '@/lib/format'
import { usePlaceStrings } from '@/i18n/place'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

const STATUS_COLOR: Record<string, TextColor> = {
  open: 'open',
  closingSoon: 'closingSoon',
  closed: 'closed',
}

/** Between hairlines: status dot and words in the status colour, today's line under it, the distance numeral at the end. */
/** The open/closed answer of a place page: a dot, the headline, until when, and the distance. */
export function StatusBlock({ place }: { place: PublicPlace }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const textColor = STATUS_COLOR[tone] ?? 'closed'
  const color = colors[textColor]
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  return (
    <View
      accessible
      accessibilityLabel={[headline, caption, distance ? t.approxDistance({ distance }) : null]
        .filter(Boolean)
        .join(t.commaSeparator)}
      style={styles.status}
    >
      <View
        style={[
          styles.dot,
          tone === 'closed' || tone === 'unknown'
            ? { borderWidth: 2, borderColor: color }
            : { backgroundColor: color },
        ]}
      />
      <View style={styles.statusTexts}>
        <AppText variant="sectionHeading" color={textColor}>
          {headline}
        </AppText>
        {caption ? (
          <AppText variant="bodySmall" color="ink2">
            {caption}
          </AppText>
        ) : null}
      </View>
      {parts ? (
        <Numeral size="lg" value={parts.value} unit={parts.unit} />
      ) : distance ? (
        <AppText variant="label" color="ink2">
          {distance}
        </AppText>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 72,
      paddingVertical: space.md,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: t.colors.separator,
    },
    dot: { width: 12, height: 12, borderRadius: radius.pill },
    statusTexts: { flex: 1, gap: space.hair },
  })
