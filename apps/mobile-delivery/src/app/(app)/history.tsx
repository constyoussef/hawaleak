import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import type { RiderTaskView } from '@hawaleak/types'
import { AppText, Button, EmptyState, Screen, Surface } from '@/components/ui'
import { fetchHistory } from '@/lib/riderApi'
import { STATUS_LABEL, STR } from '@/lib/strings'
import { space } from '@/theme'

const PAGE_SIZE = 20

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
      {items.map((t) => (
        <Surface key={t.id} style={{ gap: space.xs }}>
          <AppText variant="headline">{t.pickup.nameAr || t.pickup.name}</AppText>
          <AppText variant="bodySmall" tone="ink2">
            {t.dropoff.label}
          </AppText>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="label" tone="brand">
              {STATUS_LABEL[t.status] ?? t.status}
            </AppText>
            <AppText variant="caption" tone="ink3">
              {new Date(t.updatedAt).toLocaleDateString('ar-EG')}
            </AppText>
          </View>
          {t.failReason ? (
            <AppText variant="caption" tone="ink3">
              {t.failReason}
            </AppText>
          ) : null}
        </Surface>
      ))}
      {!loading && !failed && items.length === 0 ? (
        <EmptyState icon="receipt-outline" title={STR.historyEmpty} note="" />
      ) : null}
      {failed ? (
        <View style={{ gap: space.md }}>
          <AppText variant="bodySmall" tone="danger" center accessibilityRole="alert">
            {STR.loadFailed}
          </AppText>
          <Button label={STR.retry} variant="secondary" onPress={() => void load(Math.max(page + 1, 1))} />
        </View>
      ) : null}
      {!failed && items.length < total ? (
        <Button label={loading ? STR.loading : STR.loadMore} variant="secondary" disabled={loading} onPress={() => void load(page + 1)} />
      ) : null}
    </Screen>
  )
}
