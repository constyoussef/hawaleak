import { StyleSheet, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { AppText, Arc, EmptyState } from '@/components/ui'
import type { LatLng } from '@/hooks/useUserLocation'
import { useAreasStrings } from '@/i18n/areas'
import type { AreaStart, ListedArea } from '@/lib/areas'
import { formatDistance } from '@/lib/format'
import { space, useThemedStyles, type Theme } from '@/theme'
import { AreaList } from './AreaList'

export interface NoAreaPanelProps {
  /** Why no area applies; null is treated like "pick". */
  start: AreaStart | null
  areas: ListedArea[]
  location?: LatLng | null
  onSelect: (slug: string) => void
}

/**
 * Home without an area (M1.3): GPS outside every live area (showing the
 * nearest one), no position and several areas, or none live yet. The user can
 * still browse any live area.
 */
export function NoAreaPanel({ start, areas, location, onSelect }: NoAreaPanelProps) {
  const styles = useThemedStyles(makeStyles)
  const { locale } = useLocale()
  const s = useAreasStrings()
  if (areas.length === 0) {
    return (
      <EmptyState
        icon="map-outline"
        title={s.emptyTitle}
        helper={s.emptyHelper}
      />
    )
  }

  const outside = start?.kind === 'outside'
  let helper = s.noArea.pickHelper
  if (start?.kind === 'outside') {
    const { nearest, distanceKm } = start
    const away = distanceKm === null ? '' : s.noArea.outsideAway({ distance: formatDistance(distanceKm) })
    helper = nearest
      ? s.noArea.outsideNearest({
          name: locale === 'en' ? nearest.nameEn || nearest.nameAr : nearest.nameAr,
          away,
        })
      : s.noArea.outsideFallback
  }

  return (
    <View style={styles.panel} testID="no-area-panel">
      {outside ? (
        <View style={styles.graphic} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Arc size={96} style={styles.arc} />
          <View style={styles.centre} />
          <View style={styles.you} />
        </View>
      ) : null}
      <View style={styles.texts}>
        <AppText variant="largeHeading" accessibilityRole="header">
          {outside ? s.noArea.outsideTitle : s.noArea.pickTitle}
        </AppText>
        <AppText variant="body" color="ink2">
          {helper}
        </AppText>
      </View>
      <View style={styles.hairline} />
      <AppText variant="label" color="ink2">
        {s.noArea.availableAreas}
      </AppText>
      <AreaList areas={areas} location={location} onSelect={onSelect} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    panel: { gap: space.md },
    texts: { gap: space.xs },
    hairline: { height: 1, backgroundColor: t.colors.hairline },
    // "You are outside the radius": the arc with an indigo centre, and the
    // peach dot out beyond it.
    graphic: { width: 120, height: 96, alignSelf: 'flex-start' },
    arc: { position: 'absolute', end: 0, top: 0 },
    centre: {
      position: 'absolute',
      end: 42,
      top: 42,
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: t.colors.brand,
    },
    you: {
      position: 'absolute',
      start: 0,
      bottom: 4,
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: t.colors.warm,
    },
  })
