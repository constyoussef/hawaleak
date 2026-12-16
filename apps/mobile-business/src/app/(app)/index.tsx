import { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useRouter, type Href } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { space } from '@/theme'
import { AppText, Button, EmptyState } from '@/components/ui'
import { BRANCH_TEXT } from '@/components/branch/BranchRow'
import { ShopFront } from '@/components/shop/ShopFront'
import { ShopSkeleton } from '@/components/shop/ShopSkeleton'
import { loadBusinesses, useBranches } from '@/lib/businessData'
import { canEditBranch, roleLabel } from '@/lib/roles'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'

export const HOME_TEXT = {
  branchesTitle: 'فروعك',
  open: BRANCH_TEXT.open,
  closed: BRANCH_TEXT.closed,
  noBranches: 'مفيش فروع ظاهرة ليك',
  noBranchesHelp: 'لما يتضاف فرع لنشاطك أو يتربط بحسابك هيظهر هنا.',
  error: 'مقدرناش نحمّل بياناتك',
  errorHelp: 'اتأكد من الاتصال وجرّب تاني.',
  retry: 'حاول تاني',
  loading: 'جاري التحميل…',
} as const

/** النهارده: the shop front. */
export default function Home() {
  const clearance = useTabBarClearance()
  const router = useRouter()
  const businessStatus = useBusinessStore((s) => s.status)
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  const { branches, loading, error, refreshing, reload, refresh } = useBranches(
    current?.business.id ?? null,
  )
  const [pickedId, setPickedId] = useState<string | null>(null)
  /** A branch as the API returned it after a save, until the list refetch catches up. */
  const [fresh, setFresh] = useState<Record<string, OwnerPlace>>({})

  // The refetch after a save is the truth again.
  useEffect(() => {
    if (!refreshing) setFresh({})
  }, [refreshing])

  if (!current) {
    if (businessStatus === 'error')
      return (
        <EmptyState icon="cloud-offline-outline" title={HOME_TEXT.error} description={HOME_TEXT.errorHelp}>
          <Button label={HOME_TEXT.retry} onPress={() => void loadBusinesses()} />
        </EmptyState>
      )
    return <ShopSkeleton />
  }

  const merged = branches.map((b) => fresh[b.id] ?? b)
  const place = merged.find((b) => b.id === pickedId) ?? merged[0] ?? null
  const canEdit = canEditBranch(current.role)
  const openBranch = (id: string) =>
    router.push({ pathname: '/branch/[id]', params: { id } } as unknown as Href)

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: clearance, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      {loading ? (
        <ShopSkeleton />
      ) : error ? (
        <EmptyState icon="cloud-offline-outline" title={HOME_TEXT.error} description={HOME_TEXT.errorHelp}>
          <Button label={HOME_TEXT.retry} onPress={reload} />
        </EmptyState>
      ) : !place ? (
        <View style={{ padding: space.lg, gap: space.sm }}>
          <AppText variant="heading">{current.business.nameAr || current.business.name}</AppText>
          <AppText variant="bodySmall" tone="ink2">
            {roleLabel(current.role)}
          </AppText>
          <EmptyState
            icon="storefront-outline"
            title={HOME_TEXT.noBranches}
            description={HOME_TEXT.noBranchesHelp}
          />
        </View>
      ) : (
        <ShopFront
          place={place}
          business={current.business}
          canEdit={canEdit}
          branches={merged}
          onSelect={setPickedId}
          onPlace={(p) => setFresh((f) => ({ ...f, [p.id]: p }))}
          onOpenBranch={() => openBranch(place.id)}
        />
      )}
    </ScrollView>
  )
}
