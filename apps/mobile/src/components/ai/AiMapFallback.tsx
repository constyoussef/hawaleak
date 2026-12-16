import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Surface, Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { displayName } from '@/lib/format'
import { radius, space, useTheme } from '@/theme'
import type { MapPayload, PlaceCardItem } from '@/lib/ai/types'

export interface AiMapFallbackProps {
  payload: MapPayload
  cards: ReadonlyArray<PlaceCardItem>
}

/** The map part without Mapbox: the ranked pins as a compact list. A pin with no card is dropped (spec section 5.2). */
export function AiMapFallback({ payload, cards }: AiMapFallbackProps) {
  const { colors } = useTheme()
  const byId = new Map(cards.map((c) => [c.placeId, c]))
  const pins = [...payload.pins]
    .sort((a, b) => a.rank - b.rank)
    .filter((p) => byId.has(p.placeId))
  if (pins.length === 0) return null
  return (
    <Surface variant="raised" radius={radius.xl} style={styles.box}>
      <View style={styles.head}>
        <Ionicons name="map-outline" size={20} color={colors.ink2} />
        <Text variant="headline">{ai.results.mapTitle}</Text>
      </View>
      <Text variant="caption" color="ink2">
        {__DEV__ ? ai.results.mapNoteDev : ai.results.mapNote}
      </Text>
      {pins.map((pin) => {
        const card = byId.get(pin.placeId)
        return card ? (
          <View key={pin.placeId} style={styles.row}>
            <View style={[styles.rank, { backgroundColor: colors.surface2 }]}>
              <Text
                variant="label"
                dense
                accessibilityLabel={ai.results.mapRank({ rank: pin.rank })}
              >
                {String(pin.rank)}
              </Text>
            </View>
            <Text variant="body" numberOfLines={1} style={styles.name}>
              {displayName(card)}
            </Text>
          </View>
        ) : null
      })}
    </Surface>
  )
}

const styles = StyleSheet.create({
  box: { padding: space.lg, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
  },
  rank: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { flex: 1 },
})
