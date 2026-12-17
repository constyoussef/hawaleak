import { HealthController } from './health.controller'

describe('HealthController', () => {
  const saved = process.env.ONLINE_CLAIMS
  afterEach(() => (saved === undefined ? delete process.env.ONLINE_CLAIMS : (process.env.ONLINE_CLAIMS = saved)))
  const controller = new HealthController({ $queryRaw: jest.fn().mockResolvedValue([1]) } as never)

  it('reports whether the rider routes are on', async () => {
    const saved = process.env.RIDERS
    process.env.RIDERS = 'on'
    await expect(controller.check()).resolves.toMatchObject({ riders: true })
    if (saved === undefined) delete process.env.RIDERS
    else process.env.RIDERS = saved
  })

  it('reports whether the AI assistant is on, from the flag only (no call to the AI service)', async () => {
    const saved = process.env.AI
    const f = jest.spyOn(global, 'fetch')
    delete process.env.AI
    await expect(controller.check()).resolves.toMatchObject({ status: 'ok', ai: false })
    process.env.AI = 'on'
    await expect(controller.check()).resolves.toMatchObject({ status: 'ok', ai: true })
    expect(f).not.toHaveBeenCalled()
    f.mockRestore()
    if (saved === undefined) delete process.env.AI
    else process.env.AI = saved
  })

  it('reports whether online claims are on', async () => {
    delete process.env.ONLINE_CLAIMS
    await expect(controller.check()).resolves.toEqual({ status: 'ok', onlineClaims: false, riders: false, ai: false })
    process.env.ONLINE_CLAIMS = 'on'
    await expect(controller.check()).resolves.toEqual({ status: 'ok', onlineClaims: true, riders: false, ai: false })
  })
})
