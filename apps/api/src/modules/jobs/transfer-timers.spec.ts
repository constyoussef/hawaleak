import 'reflect-metadata'
import { joinBusiness, removeMembership } from '../business/memberships'
import { TransferTimersJob, TRANSFER_EXPIRED_REASON } from './transfer-timers.job'

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }))
jest.mock('../business/lifecycle', () => ({
  ...jest.requireActual('../business/lifecycle'),
  markVerified: jest.fn(),
}))
jest.mock('../business/memberships', () => ({
  ...jest.requireActual('../business/memberships'),
  joinBusiness: jest.fn(async () => 'm-new'),
  removeMembership: jest.fn(),
  lockBusiness: jest.fn(),
  upgradeToPlaceOwner: jest.fn(),
}))

const NOW = new Date('2027-03-01T10:00:00Z')
const day = 86_400_000
const hour = 3_600_000

type T = { id: string; businessId: string; status: string; createdAt: Date; completesAt: Date | null; fromUserId: string; toUserId: string; previousOwnerStays: boolean; reason: string | null }

/** An in-memory transfers table that answers the job's queries and the guarded updates. */
function setup(rows: Partial<T>[], owners: Record<string, string> = { b1: 'owner-1', b2: 'owner-2', b3: 'owner-3' }) {
  const transfers: T[] = rows.map((r, i) => ({
    id: `t${i + 1}`,
    businessId: `b${i + 1}`,
    status: 'REQUESTED',
    createdAt: new Date(NOW.getTime() - 8 * day),
    completesAt: null,
    fromUserId: `owner-${i + 1}`,
    toUserId: `new-${i + 1}`,
    previousOwnerStays: true,
    reason: null,
    ...r,
  }))
  const audits: any[] = []
  const members = Object.entries(owners).map(([businessId, userId]) => ({
    id: `m-${userId}`, businessId, userId, role: 'OWNER', status: 'ACTIVE', version: 0,
  }))
  const prisma: any = {
    ownershipTransfer: {
      findMany: jest.fn(async ({ where }: any) =>
        transfers.filter((t) => {
          if (t.status !== where.status) return false
          if (where.createdAt && !(t.createdAt < where.createdAt.lt)) return false
          if (where.completesAt && !(t.completesAt && t.completesAt <= where.completesAt.lte)) return false
          return true
        }),
      ),
      findUnique: jest.fn(async ({ where }: any) => transfers.find((t) => t.id === where.id) ?? null),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const t = transfers.find((x) => x.id === where.id)
        if (!t || !where.status.in.includes(t.status)) return { count: 0 }
        const { version: _v, ...rest } = data
        Object.assign(t, rest)
        return { count: 1 }
      }),
    },
    businessMembership: {
      findFirst: jest.fn(async ({ where }: any) => members.find((m) => m.businessId === where.businessId && m.role === where.role) ?? null),
      findUnique: jest.fn(async () => null),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    membershipBranch: { deleteMany: jest.fn() },
    business: { update: jest.fn() },
    auditEvent: { create: jest.fn(async ({ data }: any) => void audits.push(data)) },
    $transaction: jest.fn((fn: any) => fn(prisma)),
  }
  const job = new TransferTimersJob({ run: jest.fn() } as never, prisma)
  return { job, prisma, transfers, audits }
}

beforeEach(() => jest.clearAllMocks())

describe('transfer-timers job (P2.9)', () => {
  it('cancels a REQUESTED transfer older than 7 days, with the reason, audited as the system', async () => {
    const { job, transfers, audits } = setup([{ createdAt: new Date(NOW.getTime() - 7 * day - 1000) }])
    expect(await job.work(NOW)).toBe(1)
    expect(transfers[0]).toMatchObject({ status: 'CANCELLED', reason: TRANSFER_EXPIRED_REASON })
    expect(audits).toHaveLength(1)
    expect(audits[0]).toMatchObject({ action: 'transfer.cancelled', actorId: null, actorDomain: 'system', reason: 'Not accepted within 7 days' })
  })

  it('leaves a REQUESTED transfer younger than 7 days alone', async () => {
    const { job, transfers } = setup([{ createdAt: new Date(NOW.getTime() - 6 * day) }])
    expect(await job.work(NOW)).toBe(0)
    expect(transfers[0].status).toBe('REQUESTED')
  })

  it('completes an ACCEPTED transfer whose cooling-off ended: roles swap', async () => {
    const { job, transfers, audits } = setup([{ status: 'ACCEPTED', completesAt: new Date(NOW.getTime() - hour) }])
    expect(await job.work(NOW)).toBe(1)
    expect(transfers[0].status).toBe('COMPLETED')
    expect(joinBusiness).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: 'new-1', role: 'OWNER', source: 'TRANSFER' }))
    expect(audits.map((a) => a.action)).toEqual(expect.arrayContaining(['transfer.completed', 'business.ownership_transferred']))
    expect(audits.every((a) => a.actorDomain === 'system')).toBe(true)
  })

  it('does not complete one still cooling off, or a DISPUTED one (an objection stops the timer)', async () => {
    const { job, transfers } = setup([
      { status: 'ACCEPTED', completesAt: new Date(NOW.getTime() + hour) },
      { status: 'DISPUTED', completesAt: new Date(NOW.getTime() - hour) },
    ])
    expect(await job.work(NOW)).toBe(0)
    expect(transfers.map((t) => t.status)).toEqual(['ACCEPTED', 'DISPUTED'])
    expect(joinBusiness).not.toHaveBeenCalled()
  })

  it('turns a due transfer into a DISPUTE when the Owner changed meanwhile', async () => {
    const { job, transfers } = setup([{ status: 'ACCEPTED', completesAt: new Date(NOW.getTime() - hour) }], { b1: 'someone-else' })
    expect(await job.work(NOW)).toBe(1)
    expect(transfers[0].status).toBe('DISPUTED')
    expect(joinBusiness).not.toHaveBeenCalled()
  })

  it('previousOwnerStays=false removes the previous Owner, promoting nobody', async () => {
    const { job } = setup([{ status: 'ACCEPTED', completesAt: new Date(NOW.getTime() - hour), previousOwnerStays: false }])
    await job.work(NOW)
    expect(removeMembership).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), expect.objectContaining({ promote: false }))
  })

  it('is idempotent: a second run finds nothing to do', async () => {
    const { job, transfers, audits } = setup([
      { createdAt: new Date(NOW.getTime() - 8 * day) },
      { status: 'ACCEPTED', completesAt: new Date(NOW.getTime() - hour) },
    ])
    expect(await job.work(NOW)).toBe(2)
    const after = JSON.stringify(transfers)
    const audited = audits.length
    expect(await job.work(NOW)).toBe(0)
    expect(JSON.stringify(transfers)).toBe(after)
    expect(audits).toHaveLength(audited)
    expect(joinBusiness).toHaveBeenCalledTimes(1)
  })

  it('a transfer a person just moved (409) is skipped, not a failure', async () => {
    const { job, prisma, transfers } = setup([{ createdAt: new Date(NOW.getTime() - 8 * day) }])
    // the person cancelled between the job's query and its guarded update
    prisma.ownershipTransfer.findUnique.mockImplementation(async () => ({ ...transfers[0], status: 'CANCELLED', businessId: 'b1' }))
    expect(await job.work(NOW)).toBe(0)
  })

  it('one transfer failing does not stop the others; the run then fails', async () => {
    const { job, transfers, prisma } = setup([
      { status: 'ACCEPTED', completesAt: new Date(NOW.getTime() - 2 * hour) },
      { status: 'ACCEPTED', completesAt: new Date(NOW.getTime() - hour) },
    ])
    ;(joinBusiness as jest.Mock).mockRejectedValueOnce(new Error('db down'))
    await expect(job.work(NOW)).rejects.toThrow(/1 transfer\(s\) failed/)
    expect(transfers[1].status).toBe('COMPLETED')
    expect(prisma.$transaction).toHaveBeenCalledTimes(2)
  })
})
