import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { displayName, distanceParts, formatDistance, statusHeadline } from '@/lib/format'
import { useWorldsStrings } from '@/i18n/worlds'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { CallButton } from '../shared/CallButton'
import { statusColor } from '../shared/StatusText'
import type { Tint } from '../shared/tint'

/**
 * The answer to "where can I ask about my medicine": the distance huge (only
 * when we know the position), the name, until when it is open, and one
 * full-width call button. The kicker is decided by `answerKicker`.
 */
export function AnswerPanel({
  place,
  kicker,
  isOpen,
  usedLocation,
  tint,
}: {
  place: PublicPlace
  kicker: string
  isOpen: boolean
  usedLocation: boolean
  tint: Tint
}) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useWorldsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const name = displayName(place)
  const parts = usedLocation && place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const unitWord = parts ? (parts.unit === '\u0643\u0645' ? t.pharmacy.unitKmWord : t.pharmacy.unitMeterWord) : null
  const color = statusColor(tone)
  const hollow = tone === 'closed' || tone === 'unknown'
  return (
    <View testID="pharmacy-answer" style={[styles.panel, { backgroundColor: tint.soft, borderColor: tint.fg }]}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[
          kicker,
          name,
          parts ? t.common.approxDistance({ distance: formatDistance(place.distanceKm!) }) : null,
          headline,
          caption,
        ]
          .filter(Boolean)
          .join(t.common.commaSeparator)}
        onPress={() => router.push(`/place/${place.id}`)}
        {...handlers}
        style={[styles.panelBody, animatedStyle]}
      >
        <View style={styles.kickerRow}>
          <Ionicons name={isOpen ? 'checkmark-circle' : 'time-outline'} size={18} color={tint.fg} />
          <Text variant="label" numberOfLines={2} style={styles.flex}>
            {kicker}
          </Text>
        </View>
        {parts ? (
          <View style={styles.bigRow}>
            <Text variant="answer" style={styles.bigNumber}>{`⁦${parts.value}⁩`}</Text>
            <Text variant="heading" color="ink2">
              {unitWord}
            </Text>
          </View>
        ) : null}
        <Text variant={parts ? 'sectionHeading' : 'largeHeading'} numberOfLines={2}>
          {name}
        </Text>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.dot,
              hollow ? { borderWidth: 2, borderColor: colors.closed } : { backgroundColor: colors[color] },
            ]}
          />
          <Text variant="label" color={color} style={styles.flex}>
            {[headline, caption].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </AnimatedPressable>
      {place.phone ? (
        <CallButton
          phone={place.phone}
          placeId={place.id}
          name={name}
          tint={tint}
          variant="wide"
          label={t.pharmacy.callToAskMedicine}
          style={styles.call}
        />
      ) : (
        <Text variant="bodySmall" color="ink2">
          {t.pharmacy.noPhone}
        </Text>
      )}
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    panel: {
      marginHorizontal: space.lg,
      borderRadius: radius.xl,
      borderWidth: 1,
      padding: space.xl,
      gap: space.lg,
    },
    panelBody: { gap: space.sm },
    kickerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
    bigNumber: { writingDirection: 'ltr' },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    dot: { width: 8, height: 8, borderRadius: radius.pill },
    call: { alignSelf: 'stretch' },
  })
