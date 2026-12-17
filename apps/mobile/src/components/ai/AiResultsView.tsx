import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import type { PublicPlace } from '@hawaleak/types'
import { SectionHeader } from '@/components/ui'
import { AiSegmented } from './AiSegmented'
import { PlacesMap } from '@/components/map/PlacesMap'
import { ai, aiKey } from '@/i18n/ai'
import { useCategories } from '@/hooks/useCategories'
import { haptics } from '@/lib/haptics'
import { loadMapbox } from '@/lib/mapbox'
import { radius, space } from '@/theme'
import type {
  ActionProposalItem,
  MapPayload,
  PlaceCardItem,
} from '@/lib/ai/types'
import { AiMapFallback } from './AiMapFallback'
import { AiPlaceResults } from './AiPlaceResults'
import { useAiMotion } from './motion'

export type ResultsView = 'list' | 'map'

const CATEGORY: Record<string, { icon: string; colorKey: string }> = {
  pharmacy: { icon: 'medkit-outline', colorKey: 'teal' },
  stationery: { icon: 'print-outline', colorKey: 'blue' },
  bookshop: { icon: 'book-outline', colorKey: 'brown' },
  grocery: { icon: 'basket-outline', colorKey: 'orange' },
}

/** The few fields PlacesMap reads, built from a card (the card has no full place record). */
const toMapPlace = (
  c: PlaceCardItem,
  categories: ReadonlyArray<{ slug: string; icon: string; colorKey: string }>,
): PublicPlace =>
  ({
    id: c.placeId,
    name: c.name,
    nameAr: c.nameAr,
    lat: c.lat,
    lng: c.lng,
    category: categories.find((k) => k.slug === c.categorySlug) ??
      CATEGORY[c.categorySlug] ?? {
        icon: 'ellipse-outline',
        colorKey: 'neutral',
      },
    openStatus: c.openNow === null ? undefined : { openNow: c.openNow },
  }) as unknown as PublicPlace

export interface AiResultsViewProps {
  items: ReadonlyArray<PlaceCardItem>
  headingKey?: string
  hideConfidence: boolean
  actions: ReadonlyArray<ActionProposalItem>
  /** The map part of the same message; without it there is no list/map switch. */
  map: MapPayload | null
  /** The device's own point for the map's user dot (never from the server). */
  userLocation?: { lat: number; lng: number } | null
  /** What the user last asked for (a follow-up chip), else the derived default. */
  view: ResultsView
  onSelect: (placeId: string) => void
  onAction: (item: ActionProposalItem) => void
}

/** place_cards with the list and map views: a segmented control, a rounded map card, and the cards below (the picked pin highlights its card). */
export function AiResultsView({
  items,
  headingKey,
  hideConfidence,
  actions,
  map,
  userLocation = null,
  view,
  onSelect,
  onAction,
}: AiResultsViewProps) {
  const { fadeIn, fadeOut, layout } = useAiMotion()
  const [mode, setMode] = useState<ResultsView>(view)
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => setMode(view), [view])
  const categories = useCategories()
  const mapPlaces = useMemo(
    () => items.map((c) => toMapPlace(c, categories)),
    [items, categories],
  )
  const Mapbox = map ? loadMapbox() : null

  return (
    <Animated.View layout={layout} style={styles.box}>
      {map ? (
        <View style={styles.head}>
          {headingKey ? (
            <View style={styles.title}>
              <SectionHeader title={aiKey(headingKey)} />
            </View>
          ) : null}
          <View style={styles.segments}>
            <AiSegmented<ResultsView>
              value={mode}
              onChange={(v) => setMode(v)}
              options={[
                { value: 'list', label: ai.view.list, icon: 'list-outline' },
                { value: 'map', label: ai.view.map, icon: 'map-outline' },
              ]}
            />
          </View>
        </View>
      ) : null}

      {map && mode === 'map' ? (
        <Animated.View
          entering={fadeIn}
          exiting={fadeOut}
          layout={layout}
          style={styles.mapCard}
        >
          {Mapbox ? (
            <PlacesMap
              places={mapPlaces}
              selectedId={picked ?? undefined}
              onSelect={(id) => {
                haptics.selection()
                setPicked(id)
              }}
              onMapPress={() => setPicked(null)}
              userLocation={map.showUserLocation ? userLocation : null}
              padding={{ top: space.xl, bottom: space.xl }}
            />
          ) : (
            <AiMapFallback payload={map} cards={items} />
          )}
        </Animated.View>
      ) : null}

      <AiPlaceResults
        items={items}
        headingKey={map ? undefined : headingKey}
        hideConfidence={hideConfidence}
        onSelect={onSelect}
        actions={actions}
        onAction={onAction}
        selectedPlaceId={picked}
      />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1 },
  segments: { flex: 1 },
  mapCard: { height: 280, borderRadius: radius.xl, overflow: 'hidden' },
})
