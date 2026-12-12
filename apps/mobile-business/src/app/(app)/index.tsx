import { RefreshControl, ScrollView, View } from 'react-native'
import { space } from '@/theme'
import { AppText, Button, EmptyState, Surface } from '@/components/ui'
import { BRANCH_TEXT, BranchRow } from '@/components/branch/BranchRow'
import { loadBusinesses, useBranches } from '@/lib/businessData'
import { roleLabel } from '@/lib/roles'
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
} as const

export default function Home() {
  const businessStatus = useBusinessStore((s) => s.status)
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  const { branches, loading, error, refreshing, reload, refresh } = useBranches(
    current?.business.id ?? null,
  )

  if (!current) {
    if (businessStatus === 'error')
      return (
        <EmptyState icon="cloud-offline-outline" title={HOME_TEXT.error} description={HOME_TEXT.errorHelp}>
          <Button label={HOME_TEXT.retry} onPress={() => void loadBusinesses()} />
        </EmptyState>
      )
    return (
      <AppText variant="body" tone="ink2" center style={{ padding: space.xxl }}>
        جاري التحميل…
      </AppText>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: space.lg, gap: space.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      <View style={{ gap: space.xs }}>
        <AppText variant="heading">{current.business.nameAr || current.business.name}</AppText>
        <AppText variant="bodySmall" tone="ink2">
          {roleLabel(current.role)}
        </AppText>
      </View>

      <AppText variant="headline">{HOME_TEXT.branchesTitle}</AppText>
      {loading ? (
        <AppText variant="body" tone="ink2">
          جاري التحميل…
        </AppText>
      ) : error ? (
        <Surface style={{ gap: space.md }}>
          <AppText variant="headline">{HOME_TEXT.error}</AppText>
          <AppText variant="bodySmall" tone="ink2">
            {HOME_TEXT.errorHelp}
          </AppText>
          <Button label={HOME_TEXT.retry} onPress={reload} />
        </Surface>
      ) : branches.length === 0 ? (
        <Surface style={{ gap: space.xs }}>
          <AppText variant="headline">{HOME_TEXT.noBranches}</AppText>
          <AppText variant="bodySmall" tone="ink2">
            {HOME_TEXT.noBranchesHelp}
          </AppText>
        </Surface>
      ) : (
        branches.map((p) => <BranchRow key={p.id} place={p} />)
      )}
    </ScrollView>
  )
}
