import { useQuery } from '@tanstack/react-query'
import type { PilotArea } from '@hawaleak/types'
import { api } from '@/lib/api'

/** The area the app serves (name + which place types exist there). Rarely changes. */
export function useArea() {
  return useQuery({
    queryKey: ['area'],
    staleTime: 60 * 60_000,
    queryFn: async () => (await api.get<PilotArea>('/area')).data,
  })
}
