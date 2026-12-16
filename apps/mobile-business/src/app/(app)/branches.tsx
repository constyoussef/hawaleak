import { RefreshControl, ScrollView, View } from 'react-native'
import { AppText, Button, EmptyState, Surface } from '@/components/ui'
import { useBranchText } from '@/i18n/branch'
import { useBusinessCore } from '@/i18n/businessCore'
import { BranchRow } from '@/components/branch/BranchRow'
import { useBranches } from '@/lib/businessData'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'
import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { space } from '@/theme'
import { ScreenHeader } from '@/components/layout/ScreenHeader'

/** Every branch of the current business; tap one to manage it. */
export default function Branches() {
  const clearance = useTabBarClearance()
  const b = useBranchText()
  const core = useBusinessCore()
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  const { branches, loading, error, refreshing, reload, refresh } = useBranches(
    current?.business.id ?? null,
  )
  if (!current) {
    return (
      <AppText variant="body" tone="ink2" center style={{ padding: space.xxl }}>
        {core.loading}
      </AppText>
    )
  }
  if (error) {
    return (
      <EmptyState icon="cloud-offline-outline" title={b.home.error} description={b.home.errorHelp}>
        <Button label={b.common.retry} onPress={reload} />
      </EmptyState>
    )
  }
  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: clearance, gap: space.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <ScreenHeader title={b.branches.title} subtitle={current.business.nameAr || current.business.name} icon="location" />
      <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
      {loading ? (
        <AppText variant="body" tone="ink2">
          {core.loading}
        </AppText>
      ) : branches.length === 0 ? (
        <Surface>
          <AppText variant="headline">{b.home.noBranches}</AppText>
        </Surface>
      ) : (
        branches.map((p) => <BranchRow key={p.id} place={p} />)
      )}
      </View>
    </ScrollView>
  )
}
