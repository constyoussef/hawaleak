import { Logger } from '@nestjs/common'

/** Expo accepts up to 100 messages per send call (and we ask for receipts 100 at a time). */
export const EXPO_BATCH = 100

const SEND_URL = 'https://exp.host/--/api/v2/push/send'
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts'
const TIMEOUT_MS = 15_000

export interface ExpoPushMessage {
  to: string
  title: string
  body: string
  data?: Record<string, string>
  sound?: 'default'
  priority?: 'high'
  /** Seconds the push service keeps trying; an offer pushed a minute late is useless. */
  ttl?: number
}

export type ExpoTicket = { status: 'ok'; id: string } | { status: 'error'; message?: string; details?: { error?: string } }
export type ExpoReceipt = { status: 'ok' } | { status: 'error'; message?: string; details?: { error?: string } }

/** What the push service needs from Expo; a fake stands in for it in tests. */
export interface ExpoPushClient {
  /** One ticket per message, in the same order. */
  send(messages: ExpoPushMessage[]): Promise<ExpoTicket[]>
  /** Receipts for the ids Expo has ready; ids it does not know yet are missing. */
  getReceipts(ids: string[]): Promise<Record<string, ExpoReceipt>>
}

export const EXPO_PUSH_CLIENT = Symbol('EXPO_PUSH_CLIENT')

export const chunk = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Expo Push Service over fetch (ADR-029); no SDK. `EXPO_ACCESS_TOKEN` turns on Expo's enhanced security. */
export class HttpExpoPushClient implements ExpoPushClient {
  private readonly log = new Logger('ExpoPush')

  constructor(
    private readonly accessToken: string | undefined = process.env.EXPO_ACCESS_TOKEN?.trim() || undefined,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(messages: ExpoPushMessage[]): Promise<ExpoTicket[]> {
    const tickets: ExpoTicket[] = []
    for (const batch of chunk(messages, EXPO_BATCH)) {
      const body = await this.post<{ data?: ExpoTicket[] }>(SEND_URL, batch)
      if (!Array.isArray(body.data) || body.data.length !== batch.length) throw new Error('Expo returned an unexpected ticket list')
      tickets.push(...body.data)
    }
    return tickets
  }

  async getReceipts(ids: string[]): Promise<Record<string, ExpoReceipt>> {
    const out: Record<string, ExpoReceipt> = {}
    for (const batch of chunk(ids, EXPO_BATCH)) {
      const body = await this.post<{ data?: Record<string, ExpoReceipt> }>(RECEIPTS_URL, { ids: batch })
      Object.assign(out, body.data ?? {})
    }
    return out
  }

  private async post<T>(url: string, payload: unknown): Promise<T> {
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) {
      this.log.warn(`Expo answered ${res.status}`)
      throw new Error(`Expo push request failed with ${res.status}`)
    }
    const json = (await res.json()) as T & { errors?: { message?: string }[] }
    if (json.errors?.length) throw new Error(`Expo push request refused: ${json.errors[0]?.message ?? 'unknown'}`)
    return json
  }
}
