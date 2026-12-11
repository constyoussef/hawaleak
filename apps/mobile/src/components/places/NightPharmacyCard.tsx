import { useMemo } from 'react'
import { useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { displayName, isNightInCairo, openStatusLabel } from '@/lib/format'
import { ContextCard } from './ContextCard'

/**
 * Home's one contextual card at night (22:00-06:00 Cairo): the first open
 * pharmacy, opening the open-now pharmacy list. Renders nothing otherwise,
 * or when none is open.
 */
export function NightPharmacyCard() {
  const night = isNightInCairo()
  const router = useRouter()
  const { data } = useBrowse(
    { type: PlaceType.PHARMACY, openNow: true, pageSize: 1 },
    { enabled: night },
  )
  const place = useMemo(() => flattenBrowse(data).items[0], [data])

  if (!night || !place) return null

  return (
    <ContextCard
      icon="moon"
      kicker="بالليل"
      title="صيدليات فاتحة دلوقتي"
      caption={`${displayName(place)} · ${openStatusLabel(place.openStatus).text}`}
      onPress={() => router.push('/category/pharmacy?openNow=1')}
    />
  )
}
