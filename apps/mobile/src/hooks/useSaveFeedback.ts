import { useState } from 'react'
import { useRouter } from 'expo-router'
import { useToast } from '@/components/ui'
import { uiStrings, useUiStrings } from '@/i18n/ui'
import { saveErrorMessage } from '@/lib/saveError'

/** Arabic "saved" toast, kept for screens not yet moved; prefer `useUiStrings().savedToast`. */
export const SAVED_MESSAGE = uiStrings.savedToast

/**
 * Save feedback for edit screens: a toast and (by default) back on success;
 * an inline error that stays until the next try on failure. Pass `handlers`
 * as the mutation's callbacks.
 */
export function useSaveFeedback({ goBack = true }: { goBack?: boolean } = {}) {
  const toast = useToast()
  const ui = useUiStrings()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  return {
    error,
    clearError: () => setError(null),
    handlers: {
      onSuccess: () => {
        setError(null)
        toast.show(ui.savedToast)
        if (goBack) router.back()
      },
      onError: (e: unknown) => setError(saveErrorMessage(e, { draftKept: false })),
    },
  }
}
