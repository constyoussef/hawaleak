import { StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { PublicPlace } from '@hawaleak/types'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { radius } from '@/theme'
import type { Tint } from './tint'

export type RowActionKind = 'call' | 'whatsapp' | 'directions'

/** The one quiet action of a row: call, else WhatsApp, else directions (the ActionBar order). */
export function primaryActionFor(place: Pick<PublicPlace, 'phone' | 'whatsapp'>): RowActionKind {
  if (place.phone) return 'call'
  if (place.whatsapp) return 'whatsapp'
  return 'directions'
}

/** Run one place action (each helper counts its own event). */
export function runPlaceAction(kind: RowActionKind, place: PublicPlace) {
  if (kind === 'call' && place.phone) return callPlace(place.phone, place.id)
  if (kind === 'whatsapp' && place.whatsapp) return whatsappPlace(place.whatsapp, place.id)
  return openDirections(place)
}

const ICON: Record<RowActionKind, keyof typeof Ionicons.glyphMap> = {
  call: 'call',
  whatsapp: 'logo-whatsapp',
  directions: 'navigate',
}

/**
 * The trailing action of a place row: an icon-only outlined circle in the row's
 * tint (40 visible, 48 to touch). Quiet on purpose; not a solid fill.
 */
export function RowAction({ place, name, tint }: { place: PublicPlace; name: string; tint: Tint }) {
  const { handlers, animatedStyle } = useAnimatedPress()
  const t = useWorldsSharedStrings()
  const kind = primaryActionFor(place)
  const label =
    kind === 'call' ? t.callPlaceA11y({ name }) : kind === 'whatsapp' ? t.whatsappPlaceA11y({ name }) : t.directionsTo({ name })
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => void runPlaceAction(kind, place)}
      {...handlers}
      style={[styles.base, { borderColor: tint.fg }, animatedStyle]}
    >
      <Ionicons name={ICON[kind]} size={20} color={tint.fg} />
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  base: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
})
