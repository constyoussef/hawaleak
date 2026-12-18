import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { ListRow, SectionHeader } from '@/components/ui'
import { callPlace } from '@/lib/contact'
import { accessRows } from '@/lib/accessInfo'
import { openDirections } from '@/lib/directions'
import { usePlaceStrings } from '@/i18n/place'
import { space } from '@/theme'

/**
 * «المكان»: how to reach the door (entrance, floor, landmark), the address
 * (tap = directions) and the phone number (tap = call). No map preview and no
 * copy action: the app has no static map and no clipboard dependency.
 */
export function PlaceInfoSection({ place, colorKey }: { place: PublicPlace; colorKey: string }) {
  const t = usePlaceStrings()
  const access = useMemo(() => accessRows(place), [place])
  const address = place.addressAr || place.address || place.district
  if (access.length === 0 && !address && !place.phone) return null
  return (
    <View testID="place-info" style={styles.section}>
      <SectionHeader title={t.placeHeading} />
      <View style={styles.bleed} testID={access.length > 0 ? 'place-access' : undefined}>
        {access.map((r) => (
          <ListRow key={r.key} icon={r.icon} colorKey={colorKey} title={r.text} subtitle={r.label} />
        ))}
        {address ? (
          <ListRow
            icon="location-outline"
            colorKey={colorKey}
            title={address}
            subtitle={t.addressLabel}
            chevron
            accessibilityLabel={t.directionsTo({ address })}
            onPress={() => openDirections(place)}
          />
        ) : null}
        {place.phone ? (
          <ListRow
            icon="call-outline"
            colorKey={colorKey}
            title={place.phone}
            subtitle={t.phoneLabel}
            accessibilityLabel={t.callNumberA11y({ phone: place.phone })}
            onPress={() => callPlace(place.phone!, place.id)}
          />
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  bleed: { marginHorizontal: -space.lg },
})
