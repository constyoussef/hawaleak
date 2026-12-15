import { Ionicons } from '@expo/vector-icons'
import { ListRow, ListSection, Numeral } from '@/components/ui'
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
        const distance = away === null || away === 0 ? null : formatDistance(away)
        const distanceParts = distance?.match(/^(\S+)\s+(.+)$/)
        const parts = [
          placesLabel(placeCount(a)),
          away === null ? null : away === 0 ? 'إنت فيها' : `على بعد حوالي ${distance}`,
          isLive(a) ? null : 'لسه بنجمّع أماكنها (فريق العمل بس)',
        ].filter(Boolean)
        // Visible: the distance as a Numeral at the end of the title line (the
        // spoken label keeps the full sentence).
        const visible = parts.filter((x) => !String(x).startsWith('على بعد '))
        const isSelected = a.slug === selected
        return (
          <ListRow
            key={a.id}
            icon="location"
            title={a.nameAr}
            titleEnd={
              distanceParts ? (
                <Numeral value={distanceParts[1]} unit={distanceParts[2]} />
              ) : undefined
            }
            subtitle={(distanceParts ? visible : parts).join(' · ')}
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
