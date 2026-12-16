import { RefreshControl, ScrollView, View } from 'react-native'
import { AppText, Button, EmptyState, Surface } from '@/components/ui'
import { BranchRow } from '@/components/branch/BranchRow'
import { useBranches } from '@/lib/businessData'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'
import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { space } from '@/theme'
import { ScreenHeader } from '@/components/layout/ScreenHeader'

export const BRANCHES_TEXT = {
  title: 'الفروع',
  empty: 'مفيش فروع ظاهرة ليك',
  error: 'مقدرناش نحمّل بياناتك',
  retry: 'حاول تاني',
} as const

/** Every branch of the current business; tap one to manage it. */
export default function Branches() {
  const clearance = useTabBarClearance()
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  const { branches, loading, error, refreshing, reload, refresh } = useBranches(
    current?.business.id ?? null,
  )
  if (!current) {
    return (
      <AppText variant="body" tone="ink2" center style={{ padding: space.xxl }}>
        جاري التحميل…
      </AppText>
    )
  }
  if (error) {
    return (
      <EmptyState icon="cloud-offline-outline" title={BRANCHES_TEXT.error} description="اتأكد من الاتصال وجرّب تاني.">
        <Button label={BRANCHES_TEXT.retry} onPress={reload} />
      </EmptyState>
    )
  }
  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: clearance, gap: space.md }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <ScreenHeader title={BRANCHES_TEXT.title} subtitle={current.business.nameAr || current.business.name} icon="location" />
      <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
      {loading ? (
        <AppText variant="body" tone="ink2">
          جاري التحميل…
        </AppText>
      ) : branches.length === 0 ? (
        <Surface>
          <AppText variant="headline">{BRANCHES_TEXT.empty}</AppText>
        </Surface>
      ) : (
        branches.map((p) => <BranchRow key={p.id} place={p} />)
      )}
      </View>
    </ScrollView>
  )
}
