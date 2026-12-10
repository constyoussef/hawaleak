import 'reflect-metadata'
import { NotFoundException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PermissionGuard } from '../auth/permission.guard'
import { ThrottlerGuard } from '@nestjs/throttler'
import { AuthController } from '../auth/auth.controller'
import { ClaimantClaimsController } from './claimant-claims.controller'
import { OnlineClaimsGuard, onlineClaimsEnabled } from './online-claims.guard'

describe('ONLINE_CLAIMS flag', () => {
  const saved = process.env.ONLINE_CLAIMS
  afterEach(() => (saved === undefined ? delete process.env.ONLINE_CLAIMS : (process.env.ONLINE_CLAIMS = saved)))

  it('is off by default', () => {
    expect(onlineClaimsEnabled({})).toBe(false)
  })

  it.each(['on', ' ON ', 'On'])('is on for %p', (v) => {
    expect(onlineClaimsEnabled({ ONLINE_CLAIMS: v })).toBe(true)
  })

  it.each(['off', '', 'true', '1', 'yes', 'onn', 'enabled'])('is off for %p', (v) => {
    expect(onlineClaimsEnabled({ ONLINE_CLAIMS: v })).toBe(false)
  })

  it('the guard answers 404 while off and lets the request on when on', () => {
    const guard = new OnlineClaimsGuard()
    delete process.env.ONLINE_CLAIMS
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.ONLINE_CLAIMS = 'off'
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.ONLINE_CLAIMS = ' ON '
    expect(guard.canActivate()).toBe(true)
  })

  it('runs before authentication, so unauthenticated callers get 404 too', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ClaimantClaimsController) as unknown[]
    expect(guards).toEqual([OnlineClaimsGuard, JwtAuthGuard, PermissionGuard])
  })

  it('guards owner sign-up first too: 404 while off, before the throttler', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, AuthController.prototype.ownerSignup) as unknown[]
    expect(guards).toEqual([OnlineClaimsGuard, ThrottlerGuard])
  })
})
