import { useCallback, useEffect, useRef, useState } from 'react'
import { SAVED_MESSAGE, saveErrorMessage, useBranchSync } from '@/lib/ownerApi'

/**
 * One save at a time for a form: tracks busy, the Arabic error (kept until
 * the next try) and the "saved" note. A success also tells the home list to
 * refetch.
 */
export function useSaver() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const busy = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, failure?: (e: unknown) => string): Promise<T | undefined> => {
      if (busy.current) return undefined
      busy.current = true
      setSaving(true)
      setError(null)
      setSaved(null)
      try {
        const out = await fn()
        if (alive.current) setSaved(SAVED_MESSAGE)
        useBranchSync.getState().bump()
        return out
      } catch (e) {
        if (alive.current) setError(failure ? failure(e) : saveErrorMessage(e))
        return undefined
      } finally {
        busy.current = false
        if (alive.current) setSaving(false)
      }
    },
    [],
  )
  return { saving, error, saved, run, clear: () => setError(null) }
}
