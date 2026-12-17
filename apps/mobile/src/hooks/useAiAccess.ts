import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/useAuthStore'

/**
 * Whether the API has the assistant on (`GET /health` says `ai: true`, in dev
 * and production alike). While it loads, or when /health fails, the answer is
 * "off": an entry point never shows for a feature that may 404, and nothing
 * hints that AI exists (expo-workspace-integration.md section 14).
 */
export function useAiFlag(): { flagOn: boolean; loading: boolean } {
  const { data, isPending } = useQuery({
    queryKey: ['config', 'ai'],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () =>
      (await api.get<{ ai?: boolean }>('/health')).data.ai === true,
  })
  return { flagOn: data === true, loading: isPending }
}

export interface AiAccess {
  flagOn: boolean
  /** The flag or the stored session is still being read. */
  loading: boolean
  /** A session exists (token). The API still checks `ai.use` and the audience. */
  signedIn: boolean
}

export function useAiAccess(): AiAccess {
  const { flagOn, loading } = useAiFlag()
  const hydrated = useAuthStore((s) => s.hydrated)
  const signedIn = useAuthStore((s) => !!s.token)
  return { flagOn, loading: loading || !hydrated, signedIn }
}

/**
 * The one entry into the assistant, for every entry point (search card, home
 * row, profile): `visible` follows the flag; `open` goes to the workspace, or
 * to the sign-in sheet when signed out. No AI call is made from here.
 */
export function useAiEntry(): { visible: boolean; open: (q?: string) => void } {
  const router = useRouter()
  const { flagOn } = useAiFlag()
  const open = useCallback(
    (q?: string) => {
      const signedIn = !!useAuthStore.getState().token
      // `t` makes every tap a new entry, so the same words can be asked again.
      const params = q ? { q, t: String(Date.now()) } : undefined
      router.push({ pathname: signedIn ? '/ai' : '/ai/sign-in', params })
    },
    [router],
  )
  return { visible: flagOn, open }
}
