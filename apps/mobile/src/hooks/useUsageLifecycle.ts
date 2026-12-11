import { useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useArea } from '@/hooks/useArea'
import { flushUsage, trackEvent } from '@/lib/usage'

/** Coming back after this long away counts as a new app open. */
export const REOPEN_AFTER_MS = 30 * 60_000
/** Cold start: wait this long for the area before counting the open without it. */
export const AREA_WAIT_MS = 8_000

/**
 * Usage analytics lifecycle (ADR-049): APP_OPEN on launch and after 30+
 * minutes in the background, and a flush whenever the app leaves the
 * foreground. Mount once, inside the query provider.
 */
export function useUsageLifecycle(): void {
  const area = useArea()
  const areaId = area.data?.id
  const areaRef = useRef<string | undefined>(undefined)
  areaRef.current = areaId
  const opened = useRef(false)
  const ready = !area.isPending

  // Cold start: once the area is known (or it is clear there isn't one).
  useEffect(() => {
    if (opened.current) return
    const open = () => {
      if (opened.current) return
      opened.current = true
      trackEvent('APP_OPEN', { areaId: areaRef.current })
    }
    if (ready) {
      open()
      return
    }
    const id = setTimeout(open, AREA_WAIT_MS)
    return () => clearTimeout(id)
  }, [ready])

  useEffect(() => {
    let leftAt: number | null = null
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (leftAt !== null && Date.now() - leftAt >= REOPEN_AFTER_MS) {
          trackEvent('APP_OPEN', { areaId: areaRef.current })
        }
        leftAt = null
        return
      }
      if (leftAt === null) leftAt = Date.now()
      void flushUsage()
    })
    return () => sub.remove()
  }, [])
}
