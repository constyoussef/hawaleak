import 'reflect-metadata'
import { ExecutionContext } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PERMISSION_KEY } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { ClaimantClaimsController } from '../claims/claimant-claims.controller'
import { CardClaimController } from '../claims/card-claim.controller'
import { OnlineClaimsGuard } from '../claims/online-claims.guard'
import { MeTransfersController } from '../transfers/transfers.controller'
import { BusinessesController } from './businesses.controller'
import { DraftsController } from './drafts.controller'
import { InsightsQueryDto } from './dto/insights.dto'
import { InsightsController } from './insights.controller'
import { registrationOf } from './businesses.service'

const guard = new PermissionGuard(new Reflector())
const admits = (controller: new (...a: never[]) => object, handler: string, role: UserRole, aud: string) =>
  guard.canActivate({
    getHandler: () => (controller.prototype as Record<string, () => void>)[handler],
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { role, aud } }) }),
  } as unknown as ExecutionContext)

describe('registration routes for the business audience (M2)', () => {
  // Everything the app needs to register a shop, as (controller, handler).
  const routes: [string, new (...a: never[]) => object, string][] = [
    ['GET /me/businesses', BusinessesController, 'mine'],
    ['POST /me/claim-card', CardClaimController, 'claim'],
    ['POST /claims', ClaimantClaimsController, 'submit'],
    ['POST /claims/evidence', ClaimantClaimsController, 'presign'],
    ['GET /claims/mine', ClaimantClaimsController, 'mine'],
    ['POST /claims/:id/answer', ClaimantClaimsController, 'answer'],
    ['POST /claims/:id/withdraw', ClaimantClaimsController, 'withdraw'],
    ['GET /businesses/duplicates', DraftsController, 'duplicates'],
    ['POST /businesses', DraftsController, 'create'],
    ['POST /businesses/:id/submit', DraftsController, 'submit'],
    ['GET /me/transfers', MeTransfersController, 'mine'],
    ['POST /me/transfers/:id/accept', MeTransfersController, 'accept'],
    ['POST /me/transfers/:id/object', MeTransfersController, 'object'],
  ]

  it.each(routes)('%s admits a business-app token of a plain USER and of a PLACE_OWNER', (_k, c, h) => {
    for (const role of [UserRole.USER, UserRole.PLACE_OWNER]) expect(admits(c, h, role, 'business')).toBe(true)
  })

  it.each(routes)('%s admits no staff role', (_k, c, h) => {
    for (const role of [UserRole.ADMIN, UserRole.DATA_ENTRY]) expect(admits(c, h, role, 'business')).toBe(false)
  })

  it('a plain USER, who has no business.access, still reads their own list', () => {
    expect(Reflect.getMetadata(PERMISSION_KEY, BusinessesController.prototype.mine)).toBe('business.mine')
    expect(admits(BusinessesController, 'get', UserRole.USER, 'business')).toBe(false)
  })

  it('the online claim and draft routes sit behind ONLINE_CLAIMS first; the card claim does not', () => {
    const first = (c: object) => (Reflect.getMetadata(GUARDS_METADATA, c) as { name: string }[])[0].name
    expect(first(ClaimantClaimsController)).toBe(OnlineClaimsGuard.name)
    expect(first(DraftsController)).toBe(OnlineClaimsGuard.name)
    const cardGuards = (Reflect.getMetadata(GUARDS_METADATA, CardClaimController) as { name: string }[]).map((g) => g.name)
    expect(cardGuards).not.toContain(OnlineClaimsGuard.name)
  })

  it('insights is a business route: any business-app role with access, never staff', () => {
    expect(admits(InsightsController, 'get', UserRole.PLACE_OWNER, 'business')).toBe(true)
    expect(admits(InsightsController, 'get', UserRole.ADMIN, 'business')).toBe(false)
  })
})

describe('insights query', () => {
  const check = async (days: unknown) => validate(plainToInstance(InsightsQueryDto, { days }))
  it.each(['1', '7', '30', undefined])('accepts days=%s', async (d) => {
    expect(await check(d)).toHaveLength(0)
  })
  it.each(['0', '2', '31', '90', 'x', '7.5'])('refuses days=%s', async (d) => {
    expect((await check(d)).length).toBeGreaterThan(0)
  })
})

describe('registrationOf', () => {
  const claim = (status: string, extra = {}) => ({ id: 'c1', status: status as never, infoRequest: null, reason: null, ...extra })
  it('is null for a business that is no longer a draft', () => {
    expect(registrationOf('ACTIVE', 'VERIFIED')).toBeNull()
    expect(registrationOf('SUSPENDED', 'PENDING')).toBeNull()
  })
  it('maps a draft by verification and its newest claim', () => {
    expect(registrationOf('DRAFT', 'UNVERIFIED')).toEqual({ state: 'DRAFT', claimId: null, infoRequest: null, reason: null })
    expect(registrationOf('DRAFT', 'PENDING', claim('PENDING'))?.state).toBe('UNDER_REVIEW')
    expect(registrationOf('DRAFT', 'PENDING', claim('UNDER_REVIEW'))?.state).toBe('UNDER_REVIEW')
    expect(registrationOf('DRAFT', 'PENDING', claim('MORE_INFO_REQUIRED', { infoRequest: 'Photo of the sign' }))).toEqual({
      state: 'MORE_INFO_REQUIRED',
      claimId: 'c1',
      infoRequest: 'Photo of the sign',
      reason: null,
    })
    expect(registrationOf('DRAFT', 'REJECTED', claim('REJECTED', { reason: 'Not at the shop' }))).toEqual({
      state: 'REJECTED',
      claimId: 'c1',
      infoRequest: null,
      reason: 'Not at the shop',
    })
  })
})
