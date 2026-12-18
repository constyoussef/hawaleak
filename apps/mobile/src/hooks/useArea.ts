import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { AreaResolution } from '@hawaleak/types'
import { api } from '@/lib/api'
import { startupArea, type ListedArea } from '@/lib/areas'
import { useAuthStore } from '@/store/useAuthStore'
import { areaStoreHydrated, useAreaStore } from '@/store/useAreaStore'
import { useUserLocation } from './useUserLocation'

/** GET /areas: live areas with counts (every area, with status, for staff). */
export function useAreas() {
  const signedIn = useAuthStore((s) => !!s.token)
  return useQuery({
    queryKey: ['areas', signedIn ? 'signed-in' : 'anonymous'],
    staleTime: 10 * 60_000,
    queryFn: async () => (await api.get<ListedArea[]>('/areas')).data,
  })
}

/**
 * Decides the launch area once per app run: GPS (via /areas/resolve), then
 * the saved choice. Mount it where the decision is shown (home).
 */
export function useAreaStartup() {
  // A 'pick' decision was made without a position (and without a saved choice):
  // a later location grant may settle it, so it stays open. Any other decision
  // (saved or explicit area, outside) is kept as is.
  const decided = useAreaStore((s) => s.start !== null && s.start.kind !== 'pick')
  const { location, resolved } = useUserLocation()
  const areas = useAreas()

  useEffect(() => {
    if (decided || !resolved || !areas.data) return
    const list = areas.data
    let cancelled = false
    ;(async () => {
      let resolution: AreaResolution | null = null
      if (location) {
        try {
          resolution = (
            await api.get<AreaResolution>('/areas/resolve', {
              params: { lat: location.lat, lng: location.lng },
            })
          ).data
        } catch {
          // Treated like no position: the saved choice or the picker.
        }
      }
      await areaStoreHydrated()
      if (cancelled) return
      const store = useAreaStore.getState()
      if (store.start && store.start.kind !== 'pick') return
      store.setStart(startupArea({ saved: store.slug, areas: list, resolution }))
    })()
    return () => {
      cancelled = true
    }
  }, [decided, resolved, location, areas.data])
}

/**
 * The area being browsed, with the list it came from. `data` is undefined
 * while loading or when no area applies (the launch decision says why).
 */
export function useArea() {
  const areas = useAreas()
  const slug = useAreaStore((s) => s.slug)
  const start = useAreaStore((s) => s.start)
  const data = areas.data?.find((a) => a.slug === slug)
  return {
    data,
    start,
    areas: areas.data ?? [],
    isPending: areas.isPending || (!data && start === null),
    isError: areas.isError,
    refetch: areas.refetch,
  }
}

/**
 * The `?area=` lists send: the selection, unless the loaded list no longer
 * has it (switched back to collecting) — then the API's default applies.
 */
export function useAreaSlug(): string | undefined {
  const slug = useAreaStore((s) => s.slug)
  const areas = useAreas()
  if (!slug) return undefined
  if (areas.data && !areas.data.some((a) => a.slug === slug)) return undefined
  return slug
}
