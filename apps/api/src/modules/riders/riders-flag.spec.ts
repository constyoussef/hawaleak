import 'reflect-metadata'
import { NotFoundException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { RiderTasksController } from './rider-tasks.controller'
import { RidersAuthController } from './riders.controller'
import { RidersEnabledGuard, ridersEnabled } from './riders-enabled.guard'

describe('RIDERS flag', () => {
  const saved = process.env.RIDERS
  afterEach(() => (saved === undefined ? delete process.env.RIDERS : (process.env.RIDERS = saved)))

  it('is off by default', () => {
    expect(ridersEnabled({})).toBe(false)
  })

  it.each(['on', ' ON ', 'On'])('is on for %p', (v) => {
    expect(ridersEnabled({ RIDERS: v })).toBe(true)
  })

  it.each(['off', '', 'true', '1', 'yes', 'onn', 'enabled'])('is off for %p', (v) => {
    expect(ridersEnabled({ RIDERS: v })).toBe(false)
  })

  it('the guard answers 404 while off and lets the request on when on', () => {
    const guard = new RidersEnabledGuard()
    delete process.env.RIDERS
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.RIDERS = 'off'
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.RIDERS = ' ON '
    expect(guard.canActivate()).toBe(true)
  })

  it('is the first guard on every rider route, before authentication and the throttler', () => {
    const proto = RidersAuthController.prototype
    for (const h of [proto.login, proto.changePassword, proto.deleteAccount]) {
      const guards = Reflect.getMetadata(GUARDS_METADATA, h) as { name: string }[]
      expect(guards[0]).toBe(RidersEnabledGuard)
    }
  })

  it('the whole task controller is behind the flag guard first', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, RiderTasksController) as { name: string }[]
    expect(guards[0]).toBe(RidersEnabledGuard)
  })
})
