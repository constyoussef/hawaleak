import { Prisma } from '@prisma/client'

/**
 * A small in-memory stand-in for the delivery tables, for unit specs only
 * (the real database is covered by delivery.integration.spec.ts). It does
 * what the mocks cannot: a transaction that rolls back when it throws,
 * transactions that run one at a time (what `SELECT ... FOR UPDATE` on the
 * request row gives), and the four partial unique indexes and the request
 * idempotency key, refused with a P2002 like Postgres.
 */
type Row = Record<string, unknown> & { id: string }

const TABLES = [
  'deliveryRequest',
  'deliveryOffer',
  'deliveryTask',
  'deliveryStatusHistory',
  'deliveryRequestEvent',
  'auditEvent',
  'riderProfile',
  'place',
] as const
type Table = (typeof TABLES)[number]

const ACTIVE = ['ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF']
const ENDED = ['DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED', 'RELEASED']

let seq = 0

function matches(row: Row, where: Record<string, unknown> | undefined): boolean {
  if (!where) return true
  return Object.entries(where).every(([k, cond]) => {
    if (k === 'request') return true // relation filters are not modelled
    const v = row[k]
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as Record<string, unknown>
      if ('in' in c) return (c.in as unknown[]).includes(v)
      if ('not' in c && Object.keys(c).length === 1) return v !== c.not
      if ('lte' in c || 'lt' in c || 'gt' in c || 'gte' in c) {
        const t = (v as Date).getTime()
        return (
          (!('lte' in c) || t <= (c.lte as Date).getTime()) &&
          (!('lt' in c) || t < (c.lt as Date).getTime()) &&
          (!('gt' in c) || t > (c.gt as Date).getTime()) &&
          (!('gte' in c) || t >= (c.gte as Date).getTime())
        )
      }
      // a compound unique key such as { taskId_clientEventId: {...} } is handled by the callers
      return false
    }
    return v === cond
  })
}

function uniqueError(index: string): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(`Unique constraint failed on the index ${index}`, {
    code: 'P2002',
    clientVersion: 'test',
    meta: { modelName: 'x', target: [index] },
  })
}

export class FakeDeliveryDb {
  data: Record<Table, Row[]> = Object.fromEntries(TABLES.map((t) => [t, [] as Row[]])) as Record<Table, Row[]>
  private chain: Promise<unknown> = Promise.resolve()
  /** Number of transactions that threw (and so rolled back). */
  rolledBack = 0

  // --- seeding -----------------------------------------------------------------
  put(table: Table, row: Record<string, unknown>): Row {
    const full = { id: `${table}-${++seq}`, ...row } as Row
    this.data[table].push(full)
    return full
  }

  rows(table: Table, where?: Record<string, unknown>): Row[] {
    return this.data[table].filter((r) => matches(r, where))
  }

  // --- the Prisma surface -------------------------------------------------------
  private model(table: Table) {
    const t = this.data[table]
    const find = (args: { where?: Record<string, unknown>; orderBy?: unknown }) => {
      let hit = t.filter((r) => matches(r, args.where))
      const ob = args.orderBy as Record<string, 'asc' | 'desc'> | Record<string, 'asc' | 'desc'>[] | undefined
      const first = Array.isArray(ob) ? ob[0] : ob
      if (first) {
        const [k, dir] = Object.entries(first)[0]
        hit = [...hit].sort((a, b) => {
          const av = a[k] as number | Date
          const bv = b[k] as number | Date
          const c = av > bv ? 1 : av < bv ? -1 : 0
          return dir === 'desc' ? -c : c
        })
      }
      return hit
    }
    return {
      findFirst: async (args: { where?: Record<string, unknown>; orderBy?: unknown; include?: unknown } = {}) => this.withInclude(table, find(args)[0] ?? null, args.include),
      findMany: async (args: { where?: Record<string, unknown>; orderBy?: unknown; take?: number; include?: unknown } = {}) => {
        const hit = find(args)
        return (args.take ? hit.slice(0, args.take) : hit).map((r) => this.withInclude(table, r, args.include))
      },
      findUnique: async (args: { where: Record<string, unknown>; include?: unknown }) => {
        const w = args.where
        let row: Row | undefined
        if ('taskId_clientEventId' in w) {
          const k = w.taskId_clientEventId as { taskId: string; clientEventId: string }
          row = t.find((r) => r.taskId === k.taskId && r.clientEventId === k.clientEventId)
        } else if ('requesterUserId_idempotencyKey' in w) {
          const k = w.requesterUserId_idempotencyKey as { requesterUserId: string; idempotencyKey: string }
          row = t.find((r) => r.requesterUserId === k.requesterUserId && r.idempotencyKey === k.idempotencyKey)
        } else row = t.find((r) => matches(r, w))
        return this.withInclude(table, row ?? null, args.include)
      },
      findUniqueOrThrow: async (args: { where: Record<string, unknown>; include?: unknown }) => {
        const row = t.find((r) => matches(r, args.where))
        if (!row) throw new Error(`${table} not found`)
        return this.withInclude(table, row, args.include)
      },
      count: async (args: { where?: Record<string, unknown> } = {}) => t.filter((r) => matches(r, args.where)).length,
      create: async (args: { data: Record<string, unknown>; include?: unknown }) => {
        const row = this.defaults(table, { id: `${table}-${++seq}`, ...args.data }) as Row
        this.checkUnique(table, row, undefined)
        t.push(row)
        return this.withInclude(table, row, args.include)
      },
      update: async (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const row = t.find((r) => matches(r, args.where))
        if (!row) throw new Error(`${table} not found`)
        const next = { ...row, ...this.applyData(row, args.data) }
        this.checkUnique(table, next, row)
        Object.assign(row, next)
        return { ...row }
      },
      updateMany: async (args: { where?: Record<string, unknown>; data: Record<string, unknown> }) => {
        const hit = t.filter((r) => matches(r, args.where))
        for (const row of hit) {
          const next = { ...row, ...this.applyData(row, args.data) }
          this.checkUnique(table, next, row)
          Object.assign(row, next)
        }
        return { count: hit.length }
      },
    }
  }

  private applyData(row: Row, data: Record<string, unknown>) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && !(v instanceof Date) && 'increment' in (v as object)) out[k] = (row[k] as number) + ((v as { increment: number }).increment)
      else out[k] = v
    }
    return out
  }

  private defaults(table: Table, row: Record<string, unknown>) {
    const now = new Date()
    if (table === 'deliveryRequest') return { status: 'PENDING', version: 0, round: 0, feeGrossPiasters: 0, commissionBps: 0, commissionPiasters: 0, goodsCashPiasters: 0, cashToCollectPiasters: 0, feePayer: 'CUSTOMER_CASH', sizeClass: 'SMALL', createdAt: now, recipientMaskedAt: null, cancelledAt: null, cancelReason: null, pricingRuleId: null, idempotencyKey: null, idempotencyHash: null, requesterBusinessId: null, requesterPlaceId: null, dropoffAddressText: null, dropoffNote: null, ...row }
    if (table === 'deliveryOffer') return { status: 'OFFERED', offeredAt: now, respondedAt: null, acceptedBy: null, ...row }
    if (table === 'deliveryTask') return { version: 0, attempt: 1, requestId: null, createdAt: now, updatedAt: now, failReason: null, cancelReason: null, releasedReason: null, releasedByKind: null, ...row }
    if (table === 'deliveryRequestEvent') return { at: now, note: null, idempotencyKey: null, ...row }
    if (table === 'deliveryStatusHistory') return { at: now, note: null, clientEventId: null, flagged: false, ...row }
    return row
  }

  /** The partial unique indexes of the migration, and the request idempotency key. */
  private checkUnique(table: Table, next: Row, prev: Row | undefined) {
    const others = (rows: Row[]) => rows.filter((r) => r !== prev && r.id !== next.id)
    if (table === 'deliveryTask') {
      if (next.riderId && ACTIVE.includes(next.status as string) && others(this.data.deliveryTask).some((r) => r.riderId === next.riderId && ACTIVE.includes(r.status as string)))
        throw uniqueError('delivery_task_one_active_per_rider')
      if (next.requestId && !ENDED.includes(next.status as string) && others(this.data.deliveryTask).some((r) => r.requestId === next.requestId && !ENDED.includes(r.status as string)))
        throw uniqueError('delivery_task_one_live_per_request')
      if (ACTIVE.includes(next.status as string) && !next.riderId) throw new Error('check delivery_task_active_has_rider')
    }
    if (table === 'deliveryOffer') {
      const o = others(this.data.deliveryOffer)
      if (next.status === 'ACCEPTED' && o.some((r) => r.requestId === next.requestId && r.status === 'ACCEPTED')) throw uniqueError('delivery_offer_one_accepted')
      if (next.status === 'OFFERED' && o.some((r) => r.requestId === next.requestId && r.riderId === next.riderId && r.status === 'OFFERED')) throw uniqueError('delivery_offer_one_open_per_rider')
      if (o.some((r) => r.requestId === next.requestId && r.riderId === next.riderId && r.round === next.round)) throw uniqueError('DeliveryOffer_requestId_riderId_round_key')
    }
    if (table === 'deliveryRequest' && next.idempotencyKey) {
      if (others(this.data.deliveryRequest).some((r) => r.requesterUserId === next.requesterUserId && r.idempotencyKey === next.idempotencyKey))
        throw uniqueError('DeliveryRequest_requesterUserId_idempotencyKey_key')
    }
    if (table === 'deliveryRequestEvent' && next.idempotencyKey) {
      if (others(this.data.deliveryRequestEvent).some((r) => r.requestId === next.requestId && r.idempotencyKey === next.idempotencyKey))
        throw uniqueError('DeliveryRequestEvent_requestId_idempotencyKey_key')
    }
    if (table === 'deliveryStatusHistory' && next.clientEventId) {
      if (others(this.data.deliveryStatusHistory).some((r) => r.taskId === next.taskId && r.clientEventId === next.clientEventId)) throw uniqueError('DeliveryStatusHistory_taskId_clientEventId_key')
    }
  }

  private withInclude(table: Table, row: Row | null, include: unknown): Row | null {
    if (!row) return null
    if (!include) return { ...row } // a copy, like Prisma: later updates must not change what the caller holds
    const inc = include as Record<string, unknown>
    const out: Record<string, unknown> = { ...row }
    if (table === 'deliveryRequest' && inc.tasks) {
      const tasks = this.data.deliveryTask.filter((t) => t.requestId === row.id).sort((a, b) => (b.attempt as number) - (a.attempt as number))
      out.tasks = tasks.slice(0, 1).map((t) => ({ ...t, rider: this.data.riderProfile.find((r) => r.id === t.riderId) ?? null }))
    }
    if (table === 'deliveryOffer' && inc.request) {
      const req = this.data.deliveryRequest.find((r) => r.id === row.requestId)!
      out.request = { ...req, pickupPlace: this.data.place.find((p) => p.id === req.pickupPlaceId) ?? { address: null } }
    }
    if (table === 'deliveryOffer' && inc.rider) out.rider = this.data.riderProfile.find((r) => r.id === row.riderId)
    if (table === 'deliveryTask' && inc.request) out.request = this.data.deliveryRequest.find((r) => r.id === row.requestId) ?? null
    return out as Row
  }

  /** The object the services receive as `PrismaService` (and as the transaction client). */
  get client() {
    const tx = {
      deliveryRequest: this.model('deliveryRequest'),
      deliveryOffer: this.model('deliveryOffer'),
      deliveryTask: this.model('deliveryTask'),
      deliveryStatusHistory: this.model('deliveryStatusHistory'),
      deliveryRequestEvent: this.model('deliveryRequestEvent'),
      auditEvent: this.model('auditEvent'),
      riderProfile: this.model('riderProfile'),
      place: this.model('place'),
      $queryRaw: async (strings: TemplateStringsArray, id: string) => {
        const sql = strings.join('?')
        const table: Table = sql.includes('"DeliveryRequest"') ? 'deliveryRequest' : 'riderProfile'
        return this.data[table].filter((r) => r.id === id).map((r) => ({ id: r.id }))
      },
    }
    const $transaction = <T>(fn: (t: typeof tx) => Promise<T>): Promise<T> => {
      // One transaction at a time, like row locks on the request; a throw undoes everything.
      const run = async () => {
        const snapshot = structuredClone(this.data)
        try {
          return await fn(tx)
        } catch (e) {
          for (const name of TABLES) this.data[name].splice(0, this.data[name].length, ...snapshot[name])
          this.rolledBack++
          throw e
        }
      }
      const next = this.chain.then(run, run)
      this.chain = next.catch(() => undefined)
      return next
    }
    return { ...tx, $transaction }
  }
}
