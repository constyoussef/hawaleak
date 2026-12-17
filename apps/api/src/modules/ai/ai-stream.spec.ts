import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { relayStream } from './ai-stream'
import { uuidv7 } from './uuid7'
import { AiUserDataReconcileJob } from '../jobs/ai-user-data-reconcile.job'

describe('uuidv7', () => {
  it('has version 7, the RFC variant, and sorts by time', () => {
    const a = uuidv7(1_000_000_000_000)
    const b = uuidv7(1_000_000_000_001)
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a < b).toBe(true)
    expect(parseInt(a.replace(/-/g, '').slice(0, 12), 16)).toBe(1_000_000_000_000)
  })
})

describe('relayStream', () => {
  let server: Server
  let upstream: Server
  let upstreamUrl = ''
  let watchdogMs = 5000
  let upstreamAborted: Promise<void>
  let markAborted: () => void

  beforeEach(async () => {
    upstreamAborted = new Promise((r) => (markAborted = r))
    upstream = createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      res.write('id: r:1\nevent: run.started\ndata: {}\n\n')
      res.on('close', markAborted) // then silence: no heartbeat
    })
    await new Promise<void>((r) => upstream.listen(0, '127.0.0.1', r))
    upstreamUrl = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`
    server = createServer(async (_req, res) => {
      const ac = new AbortController()
      const response = await fetch(upstreamUrl, { signal: ac.signal })
      await relayStream({ response, abort: () => ac.abort() }, res, { requestId: 'r', watchdogMs })
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  })
  afterEach(async () => {
    server.closeAllConnections()
    upstream.closeAllConnections()
    await Promise.all([new Promise((r) => server.close(r)), new Promise((r) => upstream.close(r))])
  })

  it('ends the response and drops the upstream when FastAPI goes silent for the watchdog time', async () => {
    watchdogMs = 150
    const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
    expect(r.headers.get('content-type')).toBe('text/event-stream; charset=utf-8')
    const text = await r.text() // resolves only because the relay ended the response
    expect(text).toBe('id: r:1\nevent: run.started\ndata: {}\n\n') // no event made up by NestJS
    await upstreamAborted
  })
})

describe('AiUserDataReconcileJob', () => {
  const saved = process.env.AI
  afterEach(() => {
    if (saved === undefined) delete process.env.AI
    else process.env.AI = saved
  })
  const make = (deleteUserData: jest.Mock) => {
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([{ id: 'a' }, { id: 'b' }]) } }
    const runner = { run: jest.fn((_n: string, fn: () => Promise<number>) => fn()) }
    return { job: new AiUserDataReconcileJob(runner as never, prisma as never, { deleteUserData } as never), prisma, runner }
  }

  it('repeats the idempotent delete for accounts deleted in the last 7 days', async () => {
    const del = jest.fn().mockResolvedValue(true)
    const { job, prisma } = make(del)
    const now = new Date('2026-12-17T00:00:00Z')
    expect(await job.work(now)).toBe(2)
    expect(del.mock.calls.map((c) => c[0])).toEqual(['a', 'b'])
    expect(prisma.user.findMany.mock.calls[0][0].where.deletedAt.gte).toEqual(new Date('2026-12-10T00:00:00Z'))
  })
  it('fails the job (so it is logged) when a deletion keeps failing', async () => {
    const { job } = make(jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false))
    await expect(job.work()).rejects.toThrow('1 of 2')
  })
  it('does nothing while AI is off', async () => {
    delete process.env.AI
    const { job, runner } = make(jest.fn().mockResolvedValue(true))
    await job.tick()
    expect(runner.run).not.toHaveBeenCalled()
    process.env.AI = 'on'
    await job.tick()
    expect(runner.run).toHaveBeenCalledWith('ai-user-data-reconcile', expect.any(Function))
  })
})
