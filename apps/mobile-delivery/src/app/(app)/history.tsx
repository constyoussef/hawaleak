import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import type { RiderTaskView } from '@hawaleak/types'
import { AppText, Banner, Button, EmptyState, Screen, Skeleton, Surface } from '@/components/ui'
import { formatDay } from '@/lib/format'
import { fetchHistory } from '@/lib/riderApi'
import { STATUS_LABEL, STR } from '@/lib/strings'
import { radius, space, useTheme } from '@/theme'

const PAGE_SIZE = 20

/** Status as a dot and a word: filled for delivered, ring for the rest, red only for a problem. */
function StatusMark({ status }: { status: string }) {
  const { colors } = useTheme()
  const tint = status === 'DELIVERED' ? colors.open : status === 'FAILED' ? colors.danger : colors.ink3
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: tint,
          backgroundColor: status === 'DELIVERED' ? tint : 'transparent',
        }}
      />
      <AppText variant="label" style={{ color: tint }}>
        {STATUS_LABEL[status] ?? status}
      </AppText>
    </View>
  )
}

function RunRow({ t }: { t: RiderTaskView }) {
  const { colors } = useTheme()
  return (
    <Surface style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ alignItems: 'center', paddingTop: space.xs }}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.routeStart }} />
          <View style={{ width: 3, flex: 1, minHeight: 16, backgroundColor: colors.separator }} />
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              borderBottomStartRadius: 0,
              backgroundColor: colors.routeEnd,
            }}
          />
        </View>
        <View style={{ flex: 1, gap: space.sm }}>
          <AppText variant="headline">{t.pickup.nameAr || t.pickup.name}</AppText>
          <AppText variant="body" tone="ink2">
            {t.dropoff.label}
          </AppText>
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTopWidth: 1,
          borderTopColor: colors.separator,
          paddingTop: space.md,
        }}
      >
        <StatusMark status={t.status} />
        <AppText variant="caption" tone="ink2">
          {formatDay(t.updatedAt)}
        </AppText>
      </View>
      {t.failReason ? (
        <AppText variant="bodySmall" tone="ink2" style={{ backgroundColor: colors.surface2, borderRadius: radius.sm, padding: space.sm }}>
          {t.failReason}
        </AppText>
      ) : null}
    </Surface>
  )
}

export default function HistoryScreen() {
  const [items, setItems] = useState<RiderTaskView[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async (next: number) => {
    setLoading(true)
    setFailed(false)
    try {
      const res = await fetchHistory(next, PAGE_SIZE)
      setItems((prev) => (next === 1 ? res.items : [...prev, ...res.items]))
      setTotal(res.total)
      setPage(next)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(1)
  }, [load])

  return (
    <Screen onRefresh={() => void load(1)} refreshing={loading && page === 0}>
      <AppText variant="heading" accessibilityRole="header">
        {STR.historyTitle}
      </AppText>
      {items.map((t) => (
        <RunRow key={t.id} t={t} />
      ))}
      {loading && items.length === 0 ? (
        <View style={{ gap: space.md }}>
          <Skeleton height={110} />
          <Skeleton height={110} />
        </View>
      ) : null}
      {!loading && !failed && items.length === 0 ? (
        <EmptyState icon="receipt-outline" title={STR.historyEmpty} note={STR.historyEmptyHint} />
      ) : null}
      {failed ? (
        <View style={{ gap: space.md }}>
          <Banner kind="danger" text={STR.loadFailed} />
          <Button label={STR.retry} variant="secondary" onPress={() => void load(Math.max(page + 1, 1))} />
        </View>
      ) : null}
      {!failed && items.length < total ? (
        <Button label={loading ? STR.loading : STR.loadMore} variant="secondary" disabled={loading} onPress={() => void load(page + 1)} />
      ) : null}
    </Screen>
  )
}
