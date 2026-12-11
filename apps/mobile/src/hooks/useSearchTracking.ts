import { useCallback, useEffect, useRef } from 'react'
import { trackSearch } from '@/lib/usage'

/** A query counts once it has been unchanged this long. */
export const SEARCH_SETTLE_MS = 2_000

/** Lower-case, single spaces: "Panadol  " and "panadol" are one search. */
export const normalizeQuery = (q: string) => q.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Records a search (ADR-049) only when it has settled: results are loaded
 * and the query hasn't changed for 2 s, or the screen is left with it.
 * Once per distinct normalized query per screen visit; never empty.
 */
export function useSearchTracking(opts: {
  query: string
  /** The results for exactly this query are loaded. */
  settled: boolean
  /** Results shown across all groups. */
  resultCount: number
  areaId?: string
}): void {
  const { query, settled, resultCount, areaId } = opts
  const sent = useRef(new Set<string>())
  const pending = useRef<{ key: string; query: string; count: number; areaId?: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const commit = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const p = pending.current
    pending.current = null
    if (!p || sent.current.has(p.key)) return
    sent.current.add(p.key)
    void trackSearch(p.query, p.count, p.areaId)
  }, [])

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const key = normalizeQuery(query)
    if (!key || !settled || sent.current.has(key)) {
      pending.current = null
      return
    }
    pending.current = { key, query: key, count: resultCount, areaId }
    timer.current = setTimeout(commit, SEARCH_SETTLE_MS)
  }, [query, settled, resultCount, areaId, commit])

  // Leaving the screen with a settled query counts it.
  useEffect(() => commit, [commit])
}
