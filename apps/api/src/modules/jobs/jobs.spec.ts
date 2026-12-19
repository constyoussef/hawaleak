import 'reflect-metadata'
import * as Sentry from '@sentry/nestjs'
import { BranchReopenJob } from './branch-reopen.job'
import { ClaimInfoTimeoutJob } from './claim-info-timeout.job'
import { DraftAbandonmentJob } from './draft-abandonment.job'
import { EvidenceRetentionJob } from './evidence-retention.job'
import { JobRunner } from './job-runner'

jest.mock('@sentry/nestjs', () => ({ captureException: jest.fn() }))

const NOW = new Date('2027-03-01T10:00:00Z')
const day = 86_400_000

/** A fake Prisma with just what the jobs touch; `$transaction` runs the callback on the same fake. */
function fakePrisma() {
  const p: Record<string, any> = {
    jobRun: { create: jest.fn().mockResolvedValue({ id: 'run1' }), update: jest.fn().mockResolvedValue({}) },
    claimRequest: { findMany: jest.fn(), updateMany: jest.fn() },
    business: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    place: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    auditEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ locked: true }]),
  }
  p.$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(p))
  return p
}
const audits = (p: ReturnType<typeof fakePrisma>) => p.auditEvent.create.mock.calls.map((c: any[]) => c[0].data)

afterEach(() => {
  delete process.env.JOBS
  jest.clearAllMocks()
})

describe('JobRunner', () => {
  it('skips everything when JOBS=off, in any case', async () => {
    const p = fakePrisma()
    const fn = jest.fn().mockResolvedValue(1)
    for (const v of ['off', 'OFF', ' Off ']) {
      process.env.JOBS = v
      expect(await new JobRunner(p as never).run('j', fn)).toEqual({ skipped: true })
    }
    expect(fn).not.toHaveBeenCalled()
    expect(p.$transaction).not.toHaveBeenCalled()
    expect(p.jobRun.create).not.toHaveBeenCalled()
  })

  it('runs by default and for JOBS=on', async () => {
    const fn = jest.fn().mockResolvedValue(1)
    for (const v of [undefined, 'on', '']) {
      if (v === undefined) delete process.env.JOBS
      else process.env.JOBS = v
      await new JobRunner(fakePrisma() as never).run('j', fn)
    }
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('skips without a JobRun row when the lock is held elsewhere', async () => {
    const p = fakePrisma()
    p.$queryRaw.mockResolvedValue([{ locked: false }])
    const fn = jest.fn()
    expect(await new JobRunner(p as never).run('j', fn)).toEqual({ skipped: true })
    expect(fn).not.toHaveBeenCalled()
    expect(p.jobRun.create).not.toHaveBeenCalled()
  })

  it('records a successful run with its count', async () => {
    const p = fakePrisma()
    const res = await new JobRunner(p as never).run('j', async () => 7)
    expect(res).toEqual({ skipped: false, ok: true })
    expect(p.jobRun.create).toHaveBeenCalledWith({ data: { name: 'j' }, select: { id: true } })
    expect(p.jobRun.update).toHaveBeenCalledWith({
      where: { id: 'run1' },
      data: { finishedAt: expect.any(Date), ok: true, count: 7, error: null },
    })
  })

  it('records a failure, reports it, and does not throw', async () => {
    const p = fakePrisma()
    const boom = new Error('boom')
    const res = await new JobRunner(p as never).run('j', async () => {
      throw boom
    })
    expect(res).toEqual({ skipped: false, ok: false })
    expect(p.jobRun.update).toHaveBeenCalledWith({
      where: { id: 'run1' },
      data: { finishedAt: expect.any(Date), ok: false, count: null, error: 'boom' },
    })
    expect(Sentry.captureException).toHaveBeenCalledWith(boom)
  })

  it('does not throw when the lock transaction itself fails', async () => {
    const p = fakePrisma()
    p.$transaction.mockRejectedValue(new Error('db down'))
    await expect(new JobRunner(p as never).run('j', async () => 1)).resolves.toEqual({ skipped: false, ok: false })
    expect(Sentry.captureException).toHaveBeenCalled()
  })

  it('locks on a stable per-name key', async () => {
    const p = fakePrisma()
    await new JobRunner(p as never).run('evidence-retention', async () => 0)
    const [strings, ...values] = p.$queryRaw.mock.calls[0]
    expect(strings.join('?')).toContain('pg_try_advisory_xact_lock(hashtext(?))')
    expect(values).toEqual(['job:evidence-retention'])
  })
})

describe('job schedules', () => {
  const cron = (cls: { prototype: { tick: unknown } }) =>
    Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', cls.prototype.tick as object)
  it.each([
    [EvidenceRetentionJob, '0 3 * * *'],
    [ClaimInfoTimeoutJob, '10 3 * * *'],
    [DraftAbandonmentJob, '20 3 * * *'],
    [BranchReopenJob, '0 * * * *'],
  ])('%p runs %s in Cairo time', (cls, expr) => {
    expect(cron(cls as never)).toMatchObject({ cronTime: expr, timeZone: 'Africa/Cairo' })
  })
})

describe('EvidenceRetentionJob', () => {
  it('deletes old evidence, stamps it, and does nothing the second time', async () => {
    const p = fakePrisma()
    const evidence = { delete: jest.fn().mockResolvedValue(undefined) }
    const job = new EvidenceRetentionJob({} as never, p as never, evidence as never)
    p.claimRequest.findMany.mockResolvedValueOnce([
      { id: 'c1', photoKey: 'evidence/u/1.jpg' },
      { id: 'c2', photoKey: 'evidence/u/2.jpg' },
    ])
    p.claimRequest.updateMany.mockResolvedValue({ count: 1 })
    expect(await job.work(NOW)).toBe(2)
    expect(p.claimRequest.findMany.mock.calls[0][0]).toMatchObject({
      where: {
        photoKey: { not: null },
        evidenceDeletedAt: null,
        decidedAt: { lt: new Date(NOW.getTime() - 90 * day) },
      },
      take: 200,
    })
    expect(evidence.delete.mock.calls.map((c) => c[0])).toEqual(['evidence/u/1.jpg', 'evidence/u/2.jpg'])
    expect(p.claimRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', evidenceDeletedAt: null },
      data: { evidenceDeletedAt: NOW },
    })
    // Second run: the rows now have evidenceDeletedAt, so the query returns nothing.
    p.claimRequest.findMany.mockResolvedValueOnce([])
    expect(await job.work(NOW)).toBe(0)
    expect(evidence.delete).toHaveBeenCalledTimes(2)
  })

  it('counts an already-missing object as deleted', async () => {
    const p = fakePrisma()
    const missing = Object.assign(new Error('gone'), { name: 'NoSuchKey' })
    const evidence = { delete: jest.fn().mockRejectedValue(missing) }
    p.claimRequest.findMany.mockResolvedValue([{ id: 'c1', photoKey: 'k' }])
    p.claimRequest.updateMany.mockResolvedValue({ count: 1 })
    expect(await new EvidenceRetentionJob({} as never, p as never, evidence as never).work(NOW)).toBe(1)
    expect(p.claimRequest.updateMany).toHaveBeenCalled()
  })

  it('keeps going past a failure, leaves it unstamped, and reports the run failed', async () => {
    const p = fakePrisma()
    const evidence = {
      delete: jest.fn().mockRejectedValueOnce(new Error('R2 down')).mockResolvedValueOnce(undefined),
    }
    p.claimRequest.findMany.mockResolvedValue([
      { id: 'c1', photoKey: 'a' },
      { id: 'c2', photoKey: 'b' },
    ])
    p.claimRequest.updateMany.mockResolvedValue({ count: 1 })
    await expect(
      new EvidenceRetentionJob({} as never, p as never, evidence as never).work(NOW),
    ).rejects.toThrow('1 of 2')
    expect(p.claimRequest.updateMany).toHaveBeenCalledTimes(1)
    expect(p.claimRequest.updateMany.mock.calls[0][0].where.id).toBe('c2')
  })
})

describe('ClaimInfoTimeoutJob', () => {
  it('withdraws stale MORE_INFO_REQUIRED claims with a system audit, once', async () => {
    const p = fakePrisma()
    const job = new ClaimInfoTimeoutJob({} as never, p as never)
    p.claimRequest.findMany.mockResolvedValueOnce([{ id: 'c1' }])
    p.claimRequest.updateMany.mockResolvedValueOnce({ count: 1 })
    expect(await job.work(NOW)).toBe(1)
    const cutoff = new Date(NOW.getTime() - 14 * day)
    expect(p.claimRequest.findMany.mock.calls[0][0].where).toEqual({
      status: 'MORE_INFO_REQUIRED',
      updatedAt: { lt: cutoff },
    })
    expect(p.claimRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', status: 'MORE_INFO_REQUIRED', updatedAt: { lt: cutoff } },
      data: { status: 'WITHDRAWN', reason: 'info-timeout', decidedAt: NOW },
    })
    expect(audits(p)).toEqual([
      expect.objectContaining({
        actorId: null,
        actorDomain: 'system',
        action: 'claim.withdrawn',
        entityType: 'ClaimRequest',
        entityId: 'c1',
        reason: 'info-timeout',
      }),
    ])
    // Second run: nothing left in MORE_INFO_REQUIRED.
    p.claimRequest.findMany.mockResolvedValueOnce([])
    expect(await job.work(NOW)).toBe(0)
    expect(p.auditEvent.create).toHaveBeenCalledTimes(1)
  })

  it('leaves a claim that changed status in between: no count, no audit', async () => {
    const p = fakePrisma()
    p.claimRequest.findMany.mockResolvedValue([{ id: 'c1' }])
    p.claimRequest.updateMany.mockResolvedValue({ count: 0 })
    expect(await new ClaimInfoTimeoutJob({} as never, p as never).work(NOW)).toBe(0)
    expect(p.auditEvent.create).not.toHaveBeenCalled()
  })
})

describe('DraftAbandonmentJob', () => {
  const draft = { status: 'DRAFT', hiddenAt: null, hiddenBy: null, suspendedFrom: null, version: 3 }

  it('archives abandoned drafts as the system, and the second run finds none', async () => {
    const p = fakePrisma()
    const job = new DraftAbandonmentJob({} as never, p as never)
    p.business.findMany.mockResolvedValueOnce([{ id: 'b1', version: 3 }])
    p.business.findUnique.mockResolvedValue(draft)
    p.business.update.mockResolvedValue({ ...draft, status: 'ARCHIVED' })
    expect(await job.work(NOW)).toBe(1)
    expect(p.business.findMany.mock.calls[0][0].where).toEqual({
      status: 'DRAFT',
      updatedAt: { lt: new Date(NOW.getTime() - 90 * day) },
    })
    expect(p.business.update.mock.calls[0][0].data).toMatchObject({ status: 'ARCHIVED', version: { increment: 1 } })
    expect(audits(p)).toEqual([
      expect.objectContaining({
        actorDomain: 'system',
        actorId: null,
        action: 'business.archived',
        entityId: 'b1',
        reason: 'abandoned draft',
      }),
    ])
    p.business.findMany.mockResolvedValueOnce([])
    expect(await job.work(NOW)).toBe(0)
    expect(p.business.update).toHaveBeenCalledTimes(1)
  })

  it('skips a business that was edited since (version conflict) or is no longer a draft', async () => {
    const p = fakePrisma()
    p.business.findMany.mockResolvedValue([
      { id: 'b1', version: 3 },
      { id: 'b2', version: 3 },
    ])
    p.business.findUnique
      .mockResolvedValueOnce({ ...draft, version: 4 })
      .mockResolvedValueOnce({ ...draft, status: 'ACTIVE' })
    expect(await new DraftAbandonmentJob({} as never, p as never).work(NOW)).toBe(0)
    expect(p.business.update).not.toHaveBeenCalled()
    expect(p.auditEvent.create).not.toHaveBeenCalled()
  })

  it('does not swallow unexpected errors', async () => {
    const p = fakePrisma()
    p.business.findMany.mockResolvedValue([{ id: 'b1', version: 3 }])
    p.business.findUnique.mockRejectedValue(new Error('db'))
    await expect(new DraftAbandonmentJob({} as never, p as never).work(NOW)).rejects.toThrow('db')
  })
})

describe('BranchReopenJob', () => {
  const closed = (extra = {}) => ({
    branchStatus: 'TEMPORARILY_CLOSED',
    reopensAt: new Date(NOW.getTime() - 1000),
    businessId: 'b1',
    ...extra,
  })

  it('reopens a due branch through changeBranchStatus with the system actor, once', async () => {
    const p = fakePrisma()
    const job = new BranchReopenJob({} as never, p as never)
    p.place.findMany.mockResolvedValueOnce([{ id: 'p1', businessId: 'b1' }])
    p.place.findUnique.mockResolvedValue(closed())
    p.business.findUnique.mockResolvedValue({ status: 'ACTIVE' })
    expect(await job.work(NOW)).toBe(1)
    expect(p.place.findMany.mock.calls[0][0].where).toEqual({
      branchStatus: 'TEMPORARILY_CLOSED',
      reopensAt: { lte: NOW },
    })
    expect(p.place.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { branchStatus: 'ACTIVE', reopensAt: null },
    })
    expect(audits(p)).toEqual([
      expect.objectContaining({ actorDomain: 'system', actorId: null, action: 'branch.status_changed', entityId: 'p1' }),
    ])
    p.place.findMany.mockResolvedValueOnce([])
    expect(await job.work(NOW)).toBe(0)
    expect(p.place.update).toHaveBeenCalledTimes(1)
  })

  it('reopens a place that has no business directly, with the same audit', async () => {
    const p = fakePrisma()
    p.place.findMany.mockResolvedValue([{ id: 'p1', businessId: null }])
    p.place.findUnique.mockResolvedValue(closed({ businessId: null }))
    expect(await new BranchReopenJob({} as never, p as never).work(NOW)).toBe(1)
    expect(p.place.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { branchStatus: 'ACTIVE', reopensAt: null },
    })
    expect(audits(p)[0]).toMatchObject({ actorDomain: 'system', action: 'branch.status_changed' })
  })

  it('leaves a branch whose closure was extended or reopened since', async () => {
    const p = fakePrisma()
    p.place.findMany.mockResolvedValue([
      { id: 'p1', businessId: 'b1' },
      { id: 'p2', businessId: 'b1' },
    ])
    p.place.findUnique
      .mockResolvedValueOnce(closed({ reopensAt: new Date(NOW.getTime() + day) }))
      .mockResolvedValueOnce(closed({ branchStatus: 'ACTIVE', reopensAt: null }))
    expect(await new BranchReopenJob({} as never, p as never).work(NOW)).toBe(0)
    expect(p.place.update).not.toHaveBeenCalled()
  })

  it('skips a branch of an archived business and carries on', async () => {
    const p = fakePrisma()
    p.place.findMany.mockResolvedValue([
      { id: 'p1', businessId: 'b1' },
      { id: 'p2', businessId: 'b2' },
    ])
    // Each branch is read twice: by the job's re-check, then by changeBranchStatus.
    p.place.findUnique
      .mockResolvedValueOnce(closed())
      .mockResolvedValueOnce(closed())
      .mockResolvedValueOnce(closed({ businessId: 'b2' }))
      .mockResolvedValueOnce(closed({ businessId: 'b2' }))
    p.business.findUnique
      .mockResolvedValueOnce({ status: 'ARCHIVED' })
      .mockResolvedValueOnce({ status: 'ACTIVE' })
    expect(await new BranchReopenJob({} as never, p as never).work(NOW)).toBe(1)
    expect(p.place.update).toHaveBeenCalledTimes(1)
  })
})

describe('PushReceiptsJob', () => {
  it('runs through the runner and reports how many tickets it handled', async () => {
    const { PushReceiptsJob } = await import('./push-receipts.job')
    const p = fakePrisma()
    const push = { processReceipts: jest.fn().mockResolvedValue(4) }
    const job = new PushReceiptsJob(new JobRunner(p as never), push as never)
    await job.tick()
    expect(push.processReceipts).toHaveBeenCalledTimes(1)
    expect(p.jobRun.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ ok: true, count: 4 }) }))
  })

  it('is scheduled every 15 minutes', async () => {
    const { PushReceiptsJob } = await import('./push-receipts.job')
    expect(Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', PushReceiptsJob.prototype.tick)).toMatchObject({ cronTime: '*/15 * * * *', name: 'push-receipts' })
  })

  it('JOBS=off skips it', async () => {
    const { PushReceiptsJob } = await import('./push-receipts.job')
    process.env.JOBS = 'off'
    const push = { processReceipts: jest.fn() }
    await new PushReceiptsJob(new JobRunner(fakePrisma() as never), push as never).tick()
    expect(push.processReceipts).not.toHaveBeenCalled()
  })
})
