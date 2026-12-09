import { Ionicons } from '@expo/vector-icons'
import { ListRow, ListSection } from '@/components/ui'
import type { LatLng } from '@/hooks/useUserLocation'
import { distanceToAreaKm, isLive, placeCount, placesLabel, type ListedArea } from '@/lib/areas'
import { formatDistance } from '@/lib/format'
import { useTheme } from '@/theme'

export interface AreaListProps {
  areas: ListedArea[]
  /** The selected area's slug: a check mark. */
  selected?: string | null
  /** The user's position, for "على بعد …" (omitted without one). */
  location?: LatLng | null
  onSelect: (slug: string) => void
}

/** Areas to browse: name, place count, distance; staff also see collecting ones, marked. */
export function AreaList({ areas, selected, location, onSelect }: AreaListProps) {
  const { colors } = useTheme()
  return (
    <ListSection>
      {areas.map((a) => {
        const away = location ? distanceToAreaKm(a, location) : null
        const parts = [
          placesLabel(placeCount(a)),
          away === null ? null : away === 0 ? 'إنت فيها' : `على بعد ${formatDistance(away)}`,
          isLive(a) ? null : 'لسه بنجمّع أماكنها (فريق العمل بس)',
        ].filter(Boolean)
        const isSelected = a.slug === selected
        return (
          <ListRow
            key={a.id}
            icon="location"
            title={a.nameAr}
            subtitle={parts.join(' · ')}
            dimmed={!isLive(a)}
            trailing={
              isSelected ? (
                <Ionicons name="checkmark" size={22} color={colors.accent} />
              ) : null
            }
            onPress={() => onSelect(a.slug)}
            accessibilityLabel={`${a.nameAr}، ${parts.join('، ')}${isSelected ? '، مختارة' : ''}`}
          />
        )
      })}
    </ListSection>
  )
}
