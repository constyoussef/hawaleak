import { useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SectionHeader } from '@/components/ui'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { useHomeStrings } from '@/i18n/home'
import { DELIVERY_MIN, STRIP_LIMIT } from '@/lib/homeSections'
import { space } from '@/theme'
import { MiniPlaceCard } from './MiniPlaceCard'

/** Places that deliver to you, as small cards. Hidden entirely below 3 places. */
export function DeliveryStrip({ margin, enabled }: { margin: number; enabled: boolean }) {
  const s = useHomeStrings()
  const { data } = useBrowse({ delivery: true, pageSize: STRIP_LIMIT }, { enabled })
  const places = useMemo(() => flattenBrowse(data).items, [data])
  if (places.length < DELIVERY_MIN) return null
  return (
    <View testID="home-delivery-strip" style={styles.section}>
      <SectionHeader title={s.deliveryTitle} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -margin }}
        contentContainerStyle={[styles.strip, { paddingHorizontal: margin }]}
      >
        {places.map((p) => (
          <MiniPlaceCard key={p.id} place={p} />
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.lg },
  strip: { gap: space.sm },
})
