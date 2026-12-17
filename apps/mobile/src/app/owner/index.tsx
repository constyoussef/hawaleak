import { useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import { useLocale } from '@hawaleak/i18n'
import { Button, EmptyState, ErrorState, ListRow, ListSection, isIconName, type IconName } from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { TransferCards } from '@/components/owner/TransferCards'
import { useOwnerPlaces } from '@/hooks/useOwner'
import { useMyTransfers } from '@/hooks/useTransfers'
import { placeCategory } from '@/lib/categories'
import { displayName } from '@/lib/format'
import { isClaimant, useAuthStore } from '@/store/useAuthStore'
import { useOwnerStrings } from '@/i18n/owner'
import { space, useThemedStyles, type Theme } from '@/theme'

/**
 * "My place": the owner's places. One place goes straight to its screen. A USER
 * who signed up to claim or add a business has no places yet: their home is
 * the requests screen.
 */
export default function OwnerIndexScreen() {
  const user = useAuthStore((s) => s.user)
  if (isClaimant(user)) return <Redirect href="/owner/requests" />
  return <OwnerHomeScreen />
}

function OwnerHomeScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { locale } = useLocale()
  const t = useOwnerStrings()
  const phone = useAuthStore((s) => s.user?.phone)
  const { data: places, isPending, isError, refetch } = useOwnerPlaces()
  const transfers = useMyTransfers()
  const hasTransfers = (transfers.data?.length ?? 0) > 0

  // One place goes straight to its screen, unless a transfer is waiting for an answer here.
  const only = places?.length === 1 && !transfers.isPending && !hasTransfers ? places[0] : null
  useEffect(() => {
    if (only) router.replace({ pathname: '/owner/[id]', params: { id: only.id } })
  }, [only, router])

  const addByCard = () =>
    router.push({ pathname: '/owner/start', params: { mode: 'claim', phone: phone ?? '' } })

  if (isPending || only || (places?.length === 1 && transfers.isPending)) return <ScreenSkeleton rows={2} />
  if (isError)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )

  if (places.length === 0 && !hasTransfers) {
    return (
      <View style={styles.pad}>
        <EmptyState
          title={t.index.emptyTitle}
          helper={t.index.emptyHelper}
          icon="storefront-outline"
          action={{ label: t.index.useCardAction, onPress: addByCard }}
        />
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <TransferCards />
      <ListSection>
        {places.map((p) => {
          const cat = placeCategory(p)
          return (
            <ListRow
              key={p.id}
              title={displayName(p)}
              subtitle={locale === 'en' ? cat.nameEn || cat.nameAr : cat.nameAr}
              icon={isIconName(cat.icon) ? (cat.icon as IconName) : 'ellipse-outline'}
              colorKey={cat.colorKey}
              chevron
              onPress={() => router.push({ pathname: '/owner/[id]', params: { id: p.id } })}
            />
          )
        })}
      </ListSection>
      <Button label={t.index.addAnotherWithCard} variant="secondary" icon="add" onPress={addByCard} />
    </ScrollView>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    content: { padding: space.xl, gap: space.xl, paddingBottom: space.xxxl },
    pad: { padding: space.xl },
  })
