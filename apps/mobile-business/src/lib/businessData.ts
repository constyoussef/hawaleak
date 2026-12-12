import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import type { MyBusiness, OwnerPlace } from '@hawaleak/types'
import { api } from '@/lib/auth'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useBranchSync } from '@/lib/ownerApi'

/** GET /me/businesses into the store. Resolves true when it worked. */
export async function loadBusinesses(): Promise<boolean> {
  const { setItems, setStatus, items } = useBusinessStore.getState()
  // Keep what is on screen while refreshing; only a first load shows a spinner.
  if (items.length === 0) setStatus('loading')
  try {
    const res = await api.get<{ items: MyBusiness[] }>('/me/businesses')
    setItems(res.data.items)
    return true
  } catch {
    setStatus('error')
    return false
  }
}

/** Every branch the member may edit (the API already applies branch limits). */
export async function fetchOwnerPlaces(): Promise<OwnerPlace[]> {
  return (await api.get<{ items: OwnerPlace[] }>('/owner/places')).data.items
}

export interface BranchesState {
  branches: OwnerPlace[]
  loading: boolean
  error: boolean
  refreshing: boolean
  reload: () => void
  refresh: () => Promise<void>
}

/**
 * The current business's branches from GET /owner/places. Refetches when the
 * business changes and when the app returns to the foreground.
 */
export function useBranches(businessId: string | null): BranchesState {
  const [all, setAll] = useState<OwnerPlace[] | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const run = useCallback(async (mode: 'load' | 'refresh') => {
    if (mode === 'load') setLoading(true)
    else setRefreshing(true)
    try {
      const items = await fetchOwnerPlaces()
      if (!alive.current) return
      setAll(items)
      setError(false)
    } catch {
      if (alive.current) setError(true)
    } finally {
      if (alive.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    if (businessId) void run('load')
  }, [businessId, run])

  const tick = useBranchSync((s) => s.tick)
  useEffect(() => {
    if (tick > 0 && businessId) void run('refresh')
  }, [tick, businessId, run])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && businessId) void run('refresh')
    })
    return () => sub.remove()
  }, [businessId, run])

  return {
    branches: businessId && all ? all.filter((p) => p.businessId === businessId) : [],
    loading: loading && all === null,
    error: error && all === null,
    refreshing,
    reload: () => void run('load'),
    refresh: async () => {
      await Promise.all([run('refresh'), loadBusinesses()])
    },
  }
}
