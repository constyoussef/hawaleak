import { RefreshControl, ScrollView, View } from 'react-native'
import type { OwnerPlace } from '@hawaleak/types'
import { radius, space, useTheme } from '@/theme'
import { AppText, Button, EmptyState, Surface } from '@/components/ui'
import { loadBusinesses, useBranches } from '@/lib/businessData'
import { activeOverride, overrideLabel } from '@/lib/ownerStatus'
import { roleLabel } from '@/lib/roles'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'

export const HOME_TEXT = {
  branchesTitle: 'فروعك',
  open: 'فاتح دلوقتي',
  closed: 'مقفول دلوقتي',
  noBranches: 'مفيش فروع ظاهرة ليك',
  noBranchesHelp: 'لما يتضاف فرع لنشاطك أو يتربط بحسابك هيظهر هنا.',
  error: 'مقدرناش نحمّل بياناتك',
  errorHelp: 'اتأكد من الاتصال وجرّب تاني.',
  retry: 'حاول تاني',
} as const

function BranchRow({ place }: { place: OwnerPlace }) {
  const { colors } = useTheme()
  const override = activeOverride(place)
  const openNow = place.openStatus ? place.openStatus.openNow : null
  return (
    <Surface style={{ gap: space.sm }}>
      <AppText variant="headline">{place.nameAr || place.name}</AppText>
      {openNow !== null ? (
        <View style={{ flexDirection: 'row' }}>
          <View
            style={{
              backgroundColor: openNow ? colors.openSoft : colors.surface2,
              borderRadius: radius.pill,
              paddingHorizontal: space.md,
              paddingVertical: space.xs,
            }}
          >
            <AppText variant="label" style={{ color: openNow ? colors.open : colors.closed }}>
              {openNow ? HOME_TEXT.open : HOME_TEXT.closed}
            </AppText>
          </View>
        </View>
      ) : null}
      {override ? (
        <AppText variant="bodySmall" tone="ink2">
          {overrideLabel(override)}
        </AppText>
      ) : null}
    </Surface>
  )
}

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
