import { StyleSheet, View } from 'react-native'
import { AppText, EmptyState } from '@/components/ui'
import type { LatLng } from '@/hooks/useUserLocation'
import type { AreaStart, ListedArea } from '@/lib/areas'
import { formatDistance } from '@/lib/format'
import { space } from '@/theme'
import { AreaList } from './AreaList'

export interface NoAreaPanelProps {
  /** Why no area applies; null is treated like "pick". */
  start: AreaStart | null
  areas: ListedArea[]
  location?: LatLng | null
  onSelect: (slug: string) => void
}

/**
 * Home without an area (M1.3): GPS outside every live area ("حواليك لسه
 * مش في منطقتك", with the nearest one), no position and several areas, or
 * none live yet. The user can still browse any live area.
 */
export function NoAreaPanel({ start, areas, location, onSelect }: NoAreaPanelProps) {
  if (areas.length === 0) {
    return (
      <EmptyState
        icon="map-outline"
        title="حواليك لسه مش متاح في أي منطقة."
        helper="بنجهّز أول المناطق دلوقتي."
      />
    )
  }

  const outside = start?.kind === 'outside'
  let helper = 'اختار المنطقة اللي عايز تشوف أماكنها.'
  if (start?.kind === 'outside') {
    const { nearest, distanceKm } = start
    const away = distanceKm === null ? '' : `، على بعد ${formatDistance(distanceKm)}`
    helper = nearest
      ? `أقرب منطقة ليك ${nearest.nameAr}${away}. تقدر تتفرّج على أماكنها.`
      : 'تقدر تتفرّج على المناطق المتاحة دلوقتي.'
  }

  return (
    <View style={styles.panel} testID="no-area-panel">
      <View style={styles.texts}>
        <AppText variant="title2" accessibilityRole="header">
          {outside ? 'حواليك لسه مش في منطقتك' : 'اختار منطقتك'}
        </AppText>
        <AppText variant="body" color="ink2">
          {helper}
        </AppText>
      </View>
      <AppText variant="label" color="ink2">
        المناطق المتاحة
      </AppText>
      <AreaList areas={areas} location={location} onSelect={onSelect} />
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { gap: space.md },
  texts: { gap: space.xs },
})
