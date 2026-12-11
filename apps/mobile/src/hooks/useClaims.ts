import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MyBusiness } from '@hawaleak/types'
import { api } from '@/lib/api'
import type { ClaimSummary, EvidencePayload } from '@/lib/ownerClaims'
import { canClaim, useAuthStore } from '@/store/useAuthStore'

/** Under 'owner' so signing out clears them with the rest of owner data. */
export const claimKeys = {
  all: ['owner', 'requests'] as const,
  claims: (userId: string | undefined) => ['owner', 'requests', 'claims', userId] as const,
  drafts: (userId: string | undefined) => ['owner', 'requests', 'drafts', userId] as const,
}

/**
 * Whether the API has online claims on (`GET /health` says so). Off or
 * unreachable: the entry points stay hidden, never a button that 404s.
 */
export function useOnlineClaims(): boolean {
  const { data } = useQuery({
    queryKey: ['config', 'onlineClaims'],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => (await api.get<{ onlineClaims?: boolean }>('/health')).data.onlineClaims === true,
  })
  return data === true
}

/** GET /claims/mine: the signed-in user's claims and draft submissions, newest first. */
export function useMyClaims() {
  const user = useAuthStore((s) => s.user)
  return useQuery({
    queryKey: claimKeys.claims(user?.id),
    enabled: canClaim(user),
    queryFn: async () => (await api.get<{ data: ClaimSummary[] }>('/claims/mine')).data.data,
  })
}

/**
 * The user's own draft businesses (GET /me/businesses, owners only). A
 * sign-up that has not created a draft yet is not an owner and gets a 403:
 * that just means no drafts.
 */
export function useMyDrafts() {
  const user = useAuthStore((s) => s.user)
  return useQuery({
    queryKey: claimKeys.drafts(user?.id),
    enabled: canClaim(user),
    queryFn: async () => {
      try {
        const { items } = (await api.get<{ items: MyBusiness[] }>('/me/businesses')).data
        return items.filter((m) => m.business.status === 'DRAFT')
      } catch (e) {
        if ((e as { response?: { status?: number } }).response?.status === 403) return []
        throw e
      }
    },
  })
}

export function useWithdrawClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post(`/claims/${encodeURIComponent(id)}/withdraw`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: claimKeys.all }),
  })
}

export interface AnswerInput {
  id: string
  note: string
  photo?: EvidencePayload
}

/** POST /claims/:id/answer: the note, and optionally a new photo (all five photo fields). */
export function useAnswerClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, note, photo }: AnswerInput) =>
      (await api.post(`/claims/${encodeURIComponent(id)}/answer`, { note, ...photo })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: claimKeys.all }),
  })
}
