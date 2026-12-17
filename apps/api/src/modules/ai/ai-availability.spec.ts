import { CallHandler, ExecutionContext, HttpException } from '@nestjs/common'
import { of } from 'rxjs'
import { AiAvailabilityInterceptor } from './ai-availability.interceptor'
import { AiServiceClient } from './ai-service.client'
import { aiNotImplemented } from './ai-error'
import { AiController } from './ai.controller'

describe('AI availability', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
    jest.restoreAllMocks()
  })

  const run = async (up: boolean) => {
    const client = { isAvailable: jest.fn().mockResolvedValue(up) } as unknown as AiServiceClient
    const setHeader = jest.fn()
    const ctx = { switchToHttp: () => ({ getResponse: () => ({ setHeader }) }) } as unknown as ExecutionContext
    const next: CallHandler = { handle: jest.fn(() => of('went on')) }
    return { result: new AiAvailabilityInterceptor(client).intercept(ctx, next), setHeader, next }
  }

  it('answers 503 AI_UNAVAILABLE with Retry-After when the service is down, without running the handler', async () => {
    const { result, setHeader, next } = await run(false)
    const err = await result.catch((e: HttpException) => e)
    expect(err).toBeInstanceOf(HttpException)
    expect((err as HttpException).getStatus()).toBe(503)
    expect((err as HttpException).getResponse()).toMatchObject({ statusCode: 503, code: 'AI_UNAVAILABLE' })
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '5')
    expect(next.handle).not.toHaveBeenCalled()
  })

  it('lets the request on when the service is up', async () => {
    const { result, next } = await run(true)
    await result
    expect(next.handle).toHaveBeenCalled()
  })

  it('the not-yet-built answer is 501 AI_NOT_IMPLEMENTED', () => {
    const e = aiNotImplemented()
    expect(e.getStatus()).toBe(501)
    expect(e.getResponse()).toMatchObject({ code: 'AI_NOT_IMPLEMENTED' })
    expect(() => new AiController().list()).toThrow(HttpException)
  })

  describe('AiServiceClient probe', () => {
    it('is unavailable without AI_SERVICE_URL and never calls fetch', async () => {
      delete process.env.AI_SERVICE_URL
      const f = jest.spyOn(global, 'fetch')
      expect(await new AiServiceClient().isAvailable()).toBe(false)
      expect(f).not.toHaveBeenCalled()
    })

    it('probes /healthz and caches the answer', async () => {
      process.env.AI_SERVICE_URL = 'http://ai.test:4710/'
      const f = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true } as Response)
      const c = new AiServiceClient()
      expect(await c.isAvailable()).toBe(true)
      expect(await c.isAvailable()).toBe(true)
      expect(f).toHaveBeenCalledTimes(1)
      expect(f.mock.calls[0][0]).toBe('http://ai.test:4710/healthz')
    })

    it('is unavailable when fetch fails or the service answers 5xx, and recovers after the short cache', async () => {
      process.env.AI_SERVICE_URL = 'http://ai.test:4710'
      const f = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'))
      const c = new AiServiceClient()
      expect(await c.isAvailable()).toBe(false)
      expect(await c.isAvailable()).toBe(false)
      expect(f).toHaveBeenCalledTimes(1)
      f.mockResolvedValue({ ok: true } as Response)
      expect(await c.isAvailable(Date.now() + 3000)).toBe(true)
      f.mockResolvedValue({ ok: false, status: 503 } as Response)
      expect(await new AiServiceClient().isAvailable()).toBe(false)
    })
  })
})
