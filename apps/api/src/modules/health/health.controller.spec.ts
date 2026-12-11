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

  it('reports whether online claims are on', async () => {
    delete process.env.ONLINE_CLAIMS
    await expect(controller.check()).resolves.toEqual({ status: 'ok', onlineClaims: false, riders: false })
    process.env.ONLINE_CLAIMS = 'on'
    await expect(controller.check()).resolves.toEqual({ status: 'ok', onlineClaims: true, riders: false })
  })
})
