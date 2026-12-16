import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Numeral, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import type { LatLng } from '@/hooks/useUserLocation'
import { distanceToAreaKm, isLive, placeCount, placesLabel, type ListedArea } from '@/lib/areas'
import { distanceParts, formatDistance } from '@/lib/format'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

export interface AreaListProps {
  areas: ListedArea[]
  /** The selected area's slug: a check mark and a tinted block. */
  selected?: string | null
  /** The user's position, for "على بعد …" (omitted without one). */
  location?: LatLng | null
  onSelect: (slug: string) => void
}

/** Areas to browse as blocks: the name, the place count, the distance; the chosen one is tinted with a check. Staff also see collecting ones, marked. */
export function AreaList({ areas, selected, location, onSelect }: AreaListProps) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.list}>
      {areas.map((a) => (
        <AreaBlock key={a.id} area={a} selected={a.slug === selected} location={location} onSelect={onSelect} />
      ))}
    </View>
  )
}

function AreaBlock({
  area: a,
  selected,
  location,
  onSelect,
}: {
  area: ListedArea
  selected: boolean
  location?: LatLng | null
  onSelect: (slug: string) => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  const away = location ? distanceToAreaKm(a, location) : null
  const distance = away === null || away === 0 ? null : formatDistance(away)
  const dist = distance && away !== null ? distanceParts(away) : null
  const parts = [
    placesLabel(placeCount(a)),
    away === null ? null : away === 0 ? 'إنت فيها' : `على بعد حوالي ${distance}`,
    isLive(a) ? null : 'لسه بنجمّع أماكنها (فريق العمل بس)',
  ].filter(Boolean)
  // Visible: the distance as a Numeral beside the name (the spoken label keeps the full sentence).
  const visible = (dist ? parts.filter((x) => !String(x).startsWith('على بعد ')) : parts).join(' · ')
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={`${a.nameAr}، ${parts.join('، ')}${selected ? '، مختارة' : ''}`}
      accessibilityState={{ selected }}
      onPress={() => onSelect(a.slug)}
      {...handlers}
      style={[
        styles.block,
        selected
          ? { backgroundColor: colors.brandSoft, borderColor: colors.brand }
          : { backgroundColor: colors.surface, borderColor: colors.separator },
        animatedStyle,
      ]}
    >
      <View style={[styles.disc, { backgroundColor: selected ? colors.brand : colors.surface2 }]}>
        <Ionicons name={selected ? 'checkmark' : 'location'} size={24} color={selected ? colors.onBrand : colors.ink2} />
      </View>
      <View style={styles.texts}>
        <Text variant="heading" numberOfLines={1}>
          {a.nameAr}
        </Text>
        <Text variant="bodySmall" color="ink2" numberOfLines={2}>
          {visible}
        </Text>
      </View>
      {dist ? <Numeral size="lg" value={dist.value} unit={dist.unit} /> : null}
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    list: { gap: space.md },
    block: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      minHeight: 88,
      padding: space.lg,
      borderRadius: radius.xl,
      borderWidth: 1,
    },
    disc: { width: 52, height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    texts: { flex: 1, gap: space.hair },
  })
