import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MyTransfer } from '@hawaleak/types'
import { api } from '@/lib/api'
import { isOpenTransfer } from '@/lib/ownerTransfers'
import { canClaim, useAuthStore } from '@/store/useAuthStore'

/** Under 'owner' so signing out clears them with the rest of owner data. */
export const transferKeys = {
  all: ['owner', 'transfers'] as const,
  mine: (userId: string | undefined) => ['owner', 'transfers', userId] as const,
}

/** GET /me/transfers: my open transfers, incoming and outgoing (a USER can receive one too). */
export function useMyTransfers() {
  const user = useAuthStore((s) => s.user)
  return useQuery({
    queryKey: transferKeys.mine(user?.id),
    enabled: canClaim(user),
    queryFn: async () =>
      (await api.get<{ data: MyTransfer[] }>('/me/transfers')).data.data.filter(isOpenTransfer),
  })
}

export type TransferCall =
  | { kind: 'accept'; transfer: MyTransfer }
  | { kind: 'object'; transfer: MyTransfer; reason: string }
  | { kind: 'cancel'; transfer: MyTransfer }

/** Accept, object (with a reason) or cancel (the Owner's own, before it is accepted); refreshes the list. */
export function useTransferAction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (call: TransferCall) => {
      const id = encodeURIComponent(call.transfer.id)
      if (call.kind === 'accept') return (await api.post(`/me/transfers/${id}/accept`)).data
      if (call.kind === 'object') return (await api.post(`/me/transfers/${id}/object`, { reason: call.reason })).data
      const business = encodeURIComponent(call.transfer.business.id)
      return (await api.post(`/businesses/${business}/transfer/${id}/cancel`)).data
    },
    // A 409/404 means it changed under us: refresh in both cases.
    onSettled: () => qc.invalidateQueries({ queryKey: transferKeys.all }),
  })
}
