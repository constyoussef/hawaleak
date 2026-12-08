import { useState } from 'react'
import { useRouter } from 'expo-router'
import { useToast } from '@/components/ui'

export const SAVED_MESSAGE = 'اتحفظ'
export const SAVE_FAILED_MESSAGE = 'الحفظ فشل. اتأكد من النت وجرّب تاني.'

/**
 * Save feedback for edit screens: a toast and (by default) back on success;
 * an inline error that stays until the next try on failure. Pass `handlers`
 * as the mutation's callbacks.
 */
export function useSaveFeedback({ goBack = true }: { goBack?: boolean } = {}) {
  const toast = useToast()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  return {
    error,
    clearError: () => setError(null),
    handlers: {
      onSuccess: () => {
        setError(null)
        toast.show(SAVED_MESSAGE)
        if (goBack) router.back()
      },
      onError: () => setError(SAVE_FAILED_MESSAGE),
    },
  }
}
