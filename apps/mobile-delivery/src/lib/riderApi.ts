import type {
  RiderAvailabilityInput,
  RiderHistoryResponse,
  RiderProfileView,
  RiderTaskEventInput,
  RiderTaskView,
} from '@hawaleak/types'
import { api } from '@/lib/api'

export async function fetchMe(): Promise<RiderProfileView> {
  return (await api.get<{ data: RiderProfileView }>('/rider/me')).data.data
}

export async function putAvailability(
  available: boolean,
): Promise<RiderProfileView> {
  return (
    await api.put<{ data: RiderProfileView }>('/rider/me/availability', {
      available,
    } satisfies RiderAvailabilityInput)
  ).data.data
}

export async function fetchActiveTask(): Promise<RiderTaskView | null> {
  return (await api.get<{ data: RiderTaskView | null }>('/rider/tasks/active'))
    .data.data
}

/** A repeated clientEventId is applied once by the server, so a retry is safe. */
export async function postTaskEvent(
  taskId: string,
  input: RiderTaskEventInput,
): Promise<RiderTaskView> {
  return (
    await api.post<{ data: RiderTaskView }>(
      `/rider/tasks/${encodeURIComponent(taskId)}/events`,
      input,
    )
  ).data.data
}

export async function fetchHistory(
  page: number,
  pageSize = 20,
): Promise<RiderHistoryResponse> {
  return (
    await api.get<RiderHistoryResponse>('/rider/history', {
      params: { page, pageSize },
    })
  ).data
}
