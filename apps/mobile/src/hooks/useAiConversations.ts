import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { AiConversation } from '@hawaleak/types'
import {
  deleteAllConversations,
  deleteConversation,
  listConversations,
} from '@/lib/ai/api'
import { useAiWorkspaceStore } from '@/store/useAiWorkspaceStore'
import { useAuthStore } from '@/store/useAuthStore'

/** `['ai','conversations', { status }]`: the base key invalidates every filter. */
export const aiKeys = {
  all: ['ai'] as const,
  conversations: ['ai', 'conversations'] as const,
  list: (status: 'active' | 'archived') =>
    ['ai', 'conversations', { status }] as const,
}

/** The history list: newest first, cursor pages, memory only (the device keeps no copy of the text). */
export function useAiConversations(status: 'active' | 'archived' = 'active') {
  const signedIn = useAuthStore((s) => !!s.token)
  return useInfiniteQuery({
    queryKey: aiKeys.list(status),
    enabled: signedIn,
    staleTime: 30_000,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      listConversations({ cursor: pageParam, limit: 20, status }),
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items) as AiConversation[],
  })
}

/** Delete one conversation (404 counts as done). The one on screen is cleared too. */
export function useDeleteAiConversation() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteConversation(id),
    onSuccess: (_void, id) => {
      if (useAiWorkspaceStore.getState().conversationId === id)
        useAiWorkspaceStore.getState().reset()
      void client.invalidateQueries({ queryKey: aiKeys.conversations })
    },
  })
}

/** Delete everything the assistant holds for this account. Clears the screen and every AI query. */
export function useDeleteAllAiConversations() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => deleteAllConversations(),
    onSuccess: () => {
      useAiWorkspaceStore.getState().reset()
      client.removeQueries({ queryKey: aiKeys.all })
    },
  })
}
