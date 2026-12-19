import type { ExpoPushClient, ExpoPushMessage, ExpoReceipt, ExpoTicket } from '../expo-push.client'

/** A fake Expo: records what was sent; tickets and receipts are set per test. */
export class FakeExpo implements ExpoPushClient {
  sent: ExpoPushMessage[][] = []
  nextTickets: ((m: ExpoPushMessage, i: number) => ExpoTicket) | null = null
  receipts: Record<string, ExpoReceipt> = {}
  receiptCalls: string[][] = []
  failSend = false
  private n = 0

  async send(messages: ExpoPushMessage[]): Promise<ExpoTicket[]> {
    if (this.failSend) throw new Error('expo down')
    this.sent.push(messages)
    return messages.map((m, i) => (this.nextTickets ? this.nextTickets(m, i) : { status: 'ok' as const, id: `t${++this.n}` }))
  }

  async getReceipts(ids: string[]): Promise<Record<string, ExpoReceipt>> {
    this.receiptCalls.push(ids)
    return Object.fromEntries(ids.filter((id) => this.receipts[id]).map((id) => [id, this.receipts[id]]))
  }

  get all(): ExpoPushMessage[] {
    return this.sent.flat()
  }
}

type Row = Record<string, unknown> & { id: string }

/** In-memory pushToken / pushTicket / riderProfile, just enough for PushService. */
export function fakePushDb() {
  const tokens: Row[] = []
  const tickets: Row[] = []
  const riders: Row[] = []
  let seq = 0
  const match = (row: Row, where: Record<string, unknown> = {}): boolean =>
    Object.entries(where).every(([k, c]) => {
      const v = row[k]
      if (c && typeof c === 'object' && !(c instanceof Date)) {
        const o = c as Record<string, unknown>
        if ('in' in o) return (o.in as unknown[]).includes(v)
        if ('lt' in o) return (v as Date) < (o.lt as Date)
      }
      return v === c
    })
  const db = {
    pushToken: {
      upsert: async (a: { where: { token: string }; create: Record<string, unknown>; update: Record<string, unknown> }) => {
        const hit = tokens.find((t) => t.token === a.where.token)
        if (hit) return Object.assign(hit, a.update)
        const row = { id: `tok${++seq}`, disabledAt: null, ...a.create } as Row
        tokens.push(row)
        return row
      },
      findMany: async (a: { where?: Record<string, unknown>; take?: number }) => tokens.filter((t) => match(t, a.where)).slice(0, a.take),
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hit = tokens.filter((t) => match(t, a.where))
        hit.forEach((t) => Object.assign(t, a.data))
        return { count: hit.length }
      },
      deleteMany: async (a: { where: Record<string, unknown> }) => {
        const hit = tokens.filter((t) => match(t, a.where))
        hit.forEach((t) => tokens.splice(tokens.indexOf(t), 1))
        return { count: hit.length }
      },
    },
    pushTicket: {
      create: async (a: { data: Record<string, unknown> }) => {
        const row = { id: `tk${++seq}`, createdAt: new Date(), ...a.data } as Row
        tickets.push(row)
        return row
      },
      findMany: async (a: { take?: number }) => [...tickets].sort((x, y) => +(x.createdAt as Date) - +(y.createdAt as Date)).slice(0, a.take),
      deleteMany: async (a: { where: Record<string, unknown> }) => {
        const hit = tickets.filter((t) => match(t, a.where))
        hit.forEach((t) => tickets.splice(tickets.indexOf(t), 1))
        return { count: hit.length }
      },
    },
    riderProfile: { findMany: async (a: { where?: Record<string, unknown> }) => riders.filter((r) => match(r, a.where)) },
  }
  return { db, tokens, tickets, riders }
}
