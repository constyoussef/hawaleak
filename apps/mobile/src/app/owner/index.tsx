import { useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { BigButton, MenuRow } from '@/components/owner/OwnerUI'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
import { useOwnerPlaces } from '@/hooks/useOwner'
import { displayName, placeTypeLabel } from '@/lib/format'
import { useAuthStore } from '@/store/useAuthStore'
import { space, useThemedStyles, type Theme } from '@/theme'

/** "مكاني": the owner's places. One place goes straight to its screen. */
export default function OwnerHomeScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const phone = useAuthStore((s) => s.user?.phone)
  const { data: places, isPending, isError, refetch } = useOwnerPlaces()

  const only = places?.length === 1 ? places[0] : null
  useEffect(() => {
    if (only) router.replace({ pathname: '/owner/[id]', params: { id: only.id } })
  }, [only, router])

  const addByCard = () =>
    router.push({ pathname: '/owner/start', params: { mode: 'claim', phone: phone ?? '' } })

  if (isPending || only) return <LoadingState />
  if (isError) return <ErrorState onRetry={refetch} />

  if (places.length === 0) {
    return (
      <View style={styles.empty}>
        <EmptyState message="مفيش أماكن مربوطة بحسابك — استخدم كارت حواليك" icon="storefront-outline" />
        <BigButton label="استخدم كارت" onPress={addByCard} />
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {places.map((p) => (
        <MenuRow
          key={p.id}
          icon="storefront-outline"
          label={displayName(p)}
          sub={placeTypeLabel(p.type)}
          onPress={() => router.push({ pathname: '/owner/[id]', params: { id: p.id } })}
        />
      ))}
      <BigButton label="ضيف مكان تاني بكارت" tone="soft" onPress={addByCard} />
    </ScrollView>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    content: { padding: space.lg, gap: space.md },
    empty: { flex: 1, justifyContent: 'center', padding: space.xl, gap: space.lg },
  })
