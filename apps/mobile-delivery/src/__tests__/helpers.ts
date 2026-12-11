import { AxiosError, type AxiosResponse } from 'axios'
import type { RiderTaskView } from '@hawaleak/types'

export const task = (over: Partial<RiderTaskView> = {}): RiderTaskView => ({
  id: 'task-1',
  status: 'ASSIGNED',
  version: 1,
  pickup: { id: 'p1', name: 'Pharmacy', nameAr: 'صيدلية النور', address: 'شارع التحرير', lat: 30.1, lng: 31.2, phone: '0101234567' },
  dropoff: { label: 'عمارة ٥ الدور ٢', lat: 30.2, lng: 31.3 },
  failReason: null,
  cancelReason: null,
  allowedNext: ['AT_PICKUP'],
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  ...over,
})

/** An axios failure with the given HTTP status (or none, for "offline"). */
export function httpError(status: number | null, data?: unknown): AxiosError {
  const config = { headers: {} } as never
  if (status === null) return new AxiosError('Network Error', 'ERR_NETWORK', config)
  const response = { status, data, statusText: '', headers: {}, config } as AxiosResponse
  return new AxiosError(`HTTP ${status}`, 'ERR_BAD_RESPONSE', config, null, response)
}
