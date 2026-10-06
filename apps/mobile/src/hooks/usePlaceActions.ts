import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { PublicPlace, ToggleCountResponse } from '@hawaleak/types'
import { api } from '@/lib/api'
import { useSavedStore } from '@/store/useSavedStore'

type Counter = 'likeCount' | 'saveCount'

/** Patch one place's counter in every cached list, page and detail. */
function patchCount(qc: QueryClient, id: string, field: Counter, value: number | ((n: number) => number)) {
  const apply = (p: PublicPlace) =>
    p.id === id ? { ...p, [field]: typeof value === 'function' ? value(p[field]) : value } : p
  qc.setQueriesData<unknown>({ queryKey: ['places'] }, (data: unknown) => {
    if (Array.isArray(data)) return data.map(apply)
    if (data && typeof data === 'object' && 'id' in data) return apply(data as PublicPlace)
    return data
  })
  qc.setQueriesData<{ pages: { items: PublicPlace[] }[] }>({ queryKey: ['reels'] }, (data) =>
    data ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.map(apply) })) } : data,
  )
}

function useToggle(kind: 'like' | 'save') {
  const qc = useQueryClient()
  const field: Counter = kind === 'like' ? 'likeCount' : 'saveCount'
  const setLocal = useSavedStore((s) => (kind === 'like' ? s.setLiked : s.setSaved))

  return useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) =>
      (await api.post<ToggleCountResponse>(`/places/${encodeURIComponent(id)}/${kind}`, { on })).data,
    // Optimistic: flip the icon and count now, roll back if the API fails.
    onMutate: ({ id, on }) => {
      setLocal(id, on)
      patchCount(qc, id, field, (n) => Math.max(0, n + (on ? 1 : -1)))
    },
    onError: (_err, { id, on }) => {
      setLocal(id, !on)
      patchCount(qc, id, field, (n) => Math.max(0, n + (on ? -1 : 1)))
    },
    onSuccess: (res) => patchCount(qc, res.id, field, res.count),
  })
}

export const useLikePlace = () => useToggle('like')
export const useSavePlace = () => useToggle('save')
