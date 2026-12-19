import 'reflect-metadata'
import * as fs from 'fs'
import * as path from 'path'
import { ExecutionContext, ForbiddenException, RequestMethod, UnauthorizedException } from '@nestjs/common'
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import { UserRole } from '@prisma/client'
import { PermissionGuard } from './permission.guard'
import { PERMISSION_KEY } from './permission.decorator'
import { RiderGuard } from '../riders/rider.guard'
import { ADMIN_AUDIENCE_ONLY, PLATFORM_PERMISSIONS, roleHas } from './permissions'

/**
 * Every route's guards and roles as they were under `@Roles` (captured
 * from the code just before P1.5). The permission guard must admit the
 * same roles on every route; the only change is that ADMIN-only routes
 * also need an admin-app token.
 */
const BEFORE = `
DELETE /businesses/:id/members/:membershipId | JwtAuthGuard,PermissionGuard | PLACE_OWNER
DELETE /doctors/:id | JwtAuthGuard,PermissionGuard | ADMIN
DELETE /doctors/:id/practices/:placeId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
DELETE /places/:id | JwtAuthGuard,PermissionGuard | ADMIN
DELETE /places/:id/owners/:userId | JwtAuthGuard,PermissionGuard | ADMIN
GET /area |  | -
GET /areas | OptionalJwtAuthGuard | -
GET /areas/:id/coverage | JwtAuthGuard,PermissionGuard | ADMIN
GET /areas/resolve |  | -
GET /businesses/:id | JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /businesses/:id/members | JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /categories |  | -
GET /categories/all | JwtAuthGuard,PermissionGuard | ADMIN
GET /changes | JwtAuthGuard,PermissionGuard | ADMIN
GET /doctors | OptionalJwtAuthGuard | -
GET /doctors/:id | OptionalJwtAuthGuard | -
GET /health |  | -
GET /me/businesses | JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
GET /owner/places | JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /owner/places/:id | JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /places | OptionalJwtAuthGuard | -
GET /places/:id | OptionalJwtAuthGuard | -
GET /places/:id/changes | JwtAuthGuard,PermissionGuard | ADMIN
GET /places/:id/owners | JwtAuthGuard,PermissionGuard | ADMIN
GET /places/browse | OptionalJwtAuthGuard | -
GET /places/in-bounds | OptionalJwtAuthGuard | -
GET /places/mine | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
GET /places/nearby | OptionalJwtAuthGuard | -
GET /places/qa | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
GET /places/qa/summary | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
GET /places/reels |  | -
GET /places/stats | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
GET /places/trending |  | -
GET /users | JwtAuthGuard,PermissionGuard | ADMIN
PATCH /areas/:id | JwtAuthGuard,PermissionGuard | ADMIN
PATCH /businesses/:id | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PATCH /businesses/:id/members/:membershipId | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PATCH /categories/:id | JwtAuthGuard,PermissionGuard | ADMIN
PATCH /categories/:id/attributes/:attrId | JwtAuthGuard,PermissionGuard | ADMIN
PATCH /doctors/:id | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
PATCH /owner/places/:id | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PATCH /places/:id | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /areas | JwtAuthGuard,PermissionGuard | ADMIN
POST /auth/invite/accept | ThrottlerGuard | -
POST /auth/login | ThrottlerGuard | -
POST /auth/logout | JwtAuthGuard | -
POST /auth/logout-all | JwtAuthGuard | -
POST /auth/owner/claim | ThrottlerGuard | -
POST /auth/owner/login | ThrottlerGuard | -
POST /auth/owner/signup | OnlineClaimsGuard,ThrottlerGuard | -
POST /auth/email/start | AuthEmailEnabledGuard,ThrottlerGuard | -
POST /auth/email/verify | AuthEmailEnabledGuard,ThrottlerGuard | -
POST /auth/refresh | ThrottlerGuard | -
POST /businesses/:id/invites | JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /categories | JwtAuthGuard,PermissionGuard | ADMIN
POST /categories/:id/attributes | JwtAuthGuard,PermissionGuard | ADMIN
POST /changes/:id/ack | JwtAuthGuard,PermissionGuard | ADMIN
POST /changes/:id/revert | JwtAuthGuard,PermissionGuard | ADMIN
POST /doctors | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /doctors/:id/verify | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /health/sentry-test | JwtAuthGuard,PermissionGuard | ADMIN
POST /places | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /places/:id/claim-code | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /places/:id/like | ThrottlerGuard | -
POST /places/:id/save | ThrottlerGuard | -
POST /places/:id/verify | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /uploads/presign | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY,PLACE_OWNER
POST /users/staff | JwtAuthGuard,PermissionGuard | ADMIN
PUT /doctors/:id/practices/:placeId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
PUT /owner/places/:id/doctors/:doctorId | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PUT /owner/places/:id/hours | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PUT /owner/places/:id/status | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PUT /places/:id/hours | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
`

/** Routes added since P1.5, in the same form. */
const ADDED = `
GET /businesses/:businessId/insights | JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /me/claim-card | JwtAuthGuard,PermissionGuard,ThrottlerGuard | PLACE_OWNER,USER
POST /auth/login/mfa | ThrottlerGuard | -
POST /auth/login/mfa/setup | ThrottlerGuard | -
POST /auth/login/mfa/enable | ThrottlerGuard | -
GET /auth/mfa | JwtAuthGuard,PermissionGuard | ADMIN
POST /auth/mfa/setup | JwtAuthGuard,PermissionGuard | ADMIN
POST /auth/mfa/enable | JwtAuthGuard,PermissionGuard,ThrottlerGuard | ADMIN
POST /auth/mfa/backup-codes | JwtAuthGuard,PermissionGuard,ThrottlerGuard | ADMIN
POST /auth/mfa/disable | JwtAuthGuard,PermissionGuard,ThrottlerGuard | ADMIN
POST /businesses/:id/hide | JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /businesses/:id/unhide | JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /businesses/:id/archive | JwtAuthGuard,PermissionGuard | PLACE_OWNER
PATCH /businesses/:id/branches/:placeId/status | JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /platform/businesses/:id | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/businesses/:id/suspend | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/businesses/:id/lift | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/businesses/:id/hide | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/businesses/:id/unhide | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/businesses/:id/archive | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/businesses/:id/restore | JwtAuthGuard,PermissionGuard | ADMIN
PATCH /platform/businesses/:id/branches/:placeId/status | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/claims/:id/evidence | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/claims | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/claims/counts | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/claims/:id | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/claims/:id/start-review | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/claims/:id/more-info | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/claims/:id/phone-check | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/claims/:id/approve | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/claims/:id/reject | JwtAuthGuard,PermissionGuard | ADMIN
POST /claims/evidence | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /claims | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
GET /claims/mine | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /claims/:id/withdraw | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /claims/:id/answer | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
GET /businesses/duplicates | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /businesses | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /businesses/:id/submit | OnlineClaimsGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /businesses/:id/transfer | JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /businesses/:id/transfer/:transferId/cancel | JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /businesses/:id/transfer/:transferId/object | JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /me/transfers | JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /me/transfers/:id/accept | JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
POST /me/transfers/:id/object | JwtAuthGuard,PermissionGuard | PLACE_OWNER,USER
GET /platform/transfers | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/transfers/:id | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/transfers | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/transfers/:id/decide | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/transfers/:id/cancel | JwtAuthGuard,PermissionGuard | ADMIN
POST /usage/events | ThrottlerGuard,OptionalJwtAuthGuard | -
POST /usage/searches | ThrottlerGuard,OptionalJwtAuthGuard | -
GET /usage/summary | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/targets | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/plan | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/plan | JwtAuthGuard,PermissionGuard | ADMIN
PATCH /platform/plan/:id | JwtAuthGuard,PermissionGuard | ADMIN
DELETE /platform/plan/:id | JwtAuthGuard,PermissionGuard | ADMIN
POST /rider/auth/login | RidersEnabledGuard,ThrottlerGuard | -
POST /rider/auth/password | RidersEnabledGuard,JwtAuthGuard,RiderGuard,ThrottlerGuard | -
GET /rider/me | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
PUT /rider/me/availability | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
GET /rider/tasks/active | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
GET /rider/tasks/:id | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
GET /rider/history | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
POST /rider/tasks/:id/events | RidersEnabledGuard,JwtAuthGuard,RiderGuard,ThrottlerGuard | -
GET /platform/riders | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/riders | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/riders/:id/activate | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/riders/:id/suspend | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/riders/:id/reset-password | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/delivery/tasks | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/delivery/tasks/:id | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/tasks | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/tasks/:id/assign | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/tasks/:id/cancel | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/tasks/:id/returned | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
GET /rider/offers | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
POST /rider/offers/:id/accept | RidersEnabledGuard,JwtAuthGuard,RiderGuard,ThrottlerGuard | -
POST /rider/offers/:id/decline | RidersEnabledGuard,JwtAuthGuard,RiderGuard,ThrottlerGuard | -
POST /rider/tasks/:id/release | RidersEnabledGuard,JwtAuthGuard,RiderGuard | -
GET /platform/delivery/requests | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/delivery/requests/:id | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/requests | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/requests/:id/offer | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/requests/:id/assign | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/requests/:id/unassign | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/requests/:id/reassign | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/delivery/requests/:id/cancel | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | ADMIN
GET /businesses/:businessId/deliveries/quote | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /businesses/:businessId/deliveries | RidersEnabledGuard,JwtAuthGuard,PermissionGuard,ThrottlerGuard | PLACE_OWNER
GET /businesses/:businessId/deliveries | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER
GET /businesses/:businessId/deliveries/:id | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER
POST /businesses/:businessId/deliveries/:id/cancel | RidersEnabledGuard,JwtAuthGuard,PermissionGuard | PLACE_OWNER
`

/** Own account (ADR-062, ADR-063): owners and plain users only, behind the sign-in limit; riders use /rider/auth/delete. */
const ACCOUNT = `
POST /account/password | JwtAuthGuard,PermissionGuard,ThrottlerGuard | PLACE_OWNER,USER
POST /account/delete | JwtAuthGuard,PermissionGuard,ThrottlerGuard | PLACE_OWNER,USER
POST /rider/auth/delete | RidersEnabledGuard,JwtAuthGuard,RiderGuard,ThrottlerGuard | -
`

/** Buildings (ADR-052, BL1.5): staff only; archive and restore are ADMIN. Location review (BL2a) is ADMIN. */
const BUILDINGS = `
GET /buildings | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
GET /buildings/nearby | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
GET /buildings/:id | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /buildings | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
PATCH /buildings/:id | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /buildings/:id/entrances | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
PATCH /buildings/:id/entrances/:entranceId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
DELETE /buildings/:id/entrances/:entranceId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /buildings/:id/floors | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
PATCH /buildings/:id/floors/:floorId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
DELETE /buildings/:id/floors/:floorId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /buildings/:id/floors/:floorId/units | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
PATCH /buildings/:id/floors/:floorId/units/:unitId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
DELETE /buildings/:id/floors/:floorId/units/:unitId | JwtAuthGuard,PermissionGuard | ADMIN,DATA_ENTRY
POST /buildings/:id/archive | JwtAuthGuard,PermissionGuard | ADMIN
POST /buildings/:id/restore | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/location/queue | JwtAuthGuard,PermissionGuard | ADMIN
GET /platform/location/evidence/:id | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/location/evidence/:id/accept | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/location/evidence/:id/reject | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/location/:targetType/:id/dispute | JwtAuthGuard,PermissionGuard | ADMIN
POST /platform/location/:targetType/:id/resolve | JwtAuthGuard,PermissionGuard | ADMIN
GET /places/:id/location-history | JwtAuthGuard,PermissionGuard | ADMIN
`

/** Push tokens (ADR-029): any signed-in audience except admin web; no permission, only the caller's own tokens. */
const PUSH = `
PUT /me/push-token | JwtAuthGuard | -
DELETE /me/push-token | JwtAuthGuard | -
`

/** Hawaleak AI (docs/architecture/hawaleak-ai): behind the AI flag; public routes also need ai.use and aud=app. */
const AI = `
POST /ai/conversations | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
GET /ai/conversations | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
GET /ai/conversations/:conversationId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
PATCH /ai/conversations/:conversationId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
DELETE /ai/conversations/:conversationId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
DELETE /ai/conversations | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
POST /ai/conversations/:conversationId/messages | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard,AiUserThrottlerGuard | PLACE_OWNER,USER
GET /ai/runs/:runId | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard | PLACE_OWNER,USER
POST /ai/runs/:runId/cancel | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard,AiUserThrottlerGuard | PLACE_OWNER,USER
GET /ai/runs/:runId/events | AiEnabledGuard,JwtAuthGuard,PermissionGuard,AiAudienceGuard,AiUserThrottlerGuard | PLACE_OWNER,USER
POST /internal/ai-tools/places-search | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/places-nearby | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/place-details | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/categories-list | AiEnabledGuard,InternalAiGuard | -
POST /internal/ai-tools/areas-resolve | AiEnabledGuard,InternalAiGuard | -
`

type Route = { key: string; guards: string; handler: object; controller: object }

function routes(): Route[] {
  const out: Route[] = []
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f)
      if (fs.statSync(p).isDirectory()) walk(p)
      else if (f.endsWith('.controller.ts')) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        for (const c of Object.values(require(p) as Record<string, unknown>)) {
          if (typeof c !== 'function' || Reflect.getMetadata(PATH_METADATA, c) === undefined) continue
          const base = Reflect.getMetadata(PATH_METADATA, c) as string
          const proto = c.prototype as Record<string, unknown>
          for (const k of Object.getOwnPropertyNames(proto)) {
            const h = proto[k]
            if (k === 'constructor' || typeof h !== 'function') continue
            const sub = Reflect.getMetadata(PATH_METADATA, h) as string | undefined
            if (sub === undefined) continue
            const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, h) as number]
            const guards = [
              ...((Reflect.getMetadata(GUARDS_METADATA, c) as { name: string }[]) ?? []),
              ...((Reflect.getMetadata(GUARDS_METADATA, h) as { name: string }[]) ?? []),
            ].map((g) => g.name)
            const full = [base, sub].filter((x) => x && x !== '/').join('/')
            out.push({ key: `${method} /${full}`, guards: guards.join(','), handler: h, controller: c })
          }
        }
      }
    }
  }
  walk(path.join(__dirname, '..'))
  return out
}

const guard = new PermissionGuard(new Reflector())
const ctx = (r: Route, user?: { role: UserRole; aud?: string | string[]; amr?: string[] }) =>
  ({
    getHandler: () => r.handler,
    getClass: () => r.controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext

function admits(r: Route, role: UserRole, aud?: string | string[]): boolean {
  try {
    return guard.canActivate(ctx(r, { role, aud }))
  } catch (e) {
    if (e instanceof UnauthorizedException) return false
    throw e
  }
}

const ROLES = Object.values(UserRole)
const expected = new Map(
  [BEFORE, ADDED, BUILDINGS, ACCOUNT, PUSH, AI]
    .join('\n')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [key, guards, roles] = l.split(' | ').map((s) => s.trim())
      return [key, { guards, roles: roles === '-' ? null : roles.split(',') }] as const
    }),
)

describe('route access is unchanged by the permission guard', () => {
  const all = routes()

  it('finds every route, and no new ones', () => {
    expect(all.map((r) => r.key).sort()).toEqual([...expected.keys()].sort())
  })

  it.each(all.map((r) => [r.key, r] as const))('%s', (_key, r) => {
    const exp = expected.get(r.key)!
    expect(r.guards).toBe(exp.guards)
    if (!exp.roles) {
      expect(r.guards).not.toContain('PermissionGuard')
      return
    }
    // A `delivery` token (P7.0.2) is refused on every existing permission route, for every role.
    expect(ROLES.filter((role) => admits(r, role, 'delivery'))).toEqual([])
    expect(ROLES.filter((role) => admits(r, role, ['delivery']))).toEqual([])
    const adminOnly = exp.roles.length === 1 && exp.roles[0] === UserRole.ADMIN
    expect(ROLES.filter((role) => admits(r, role, 'admin'))).toEqual(ROLES.filter((x) => exp.roles!.includes(x)))
    // `business` (P4.1.1) holds exactly what `app` holds.
    for (const aud of ['app', 'business'])
      expect(ROLES.filter((role) => admits(r, role, aud))).toEqual(
        adminOnly ? [] : ROLES.filter((x) => exp.roles!.includes(x)),
      )
  })
})

describe('delivery audience (P7.0.2)', () => {
  const all = routes()
  const riderRoutes = all.filter((r) => r.guards.split(',').includes('RiderGuard'))

  it('every permission is refused to a delivery token with a 401, for every role', () => {
    for (const perm of PLATFORM_PERMISSIONS) {
      class C {
        h() {}
      }
      Reflect.defineMetadata(PERMISSION_KEY, perm, C.prototype.h)
      const r = { key: perm, guards: '', handler: C.prototype.h, controller: C } satisfies Route
      for (const role of ROLES) {
        expect(() => guard.canActivate(ctx(r, { role, aud: 'delivery' }))).toThrow(UnauthorizedException)
      }
    }
  })

  it('every route behind the permission guard is covered by the loop above', () => {
    const behindPermission = all.filter((r) => r.guards.split(',').includes('PermissionGuard'))
    expect(behindPermission.length).toBeGreaterThan(0)
    for (const r of behindPermission) expect(Reflect.getMetadata(PERMISSION_KEY, r.handler) ?? Reflect.getMetadata(PERMISSION_KEY, r.controller)).toBeDefined()
  })

  it('rider routes that need a rider carry the flag guard first, then JwtAuthGuard, then RiderGuard', () => {
    expect(riderRoutes.length).toBeGreaterThan(0)
    for (const r of riderRoutes) {
      const g = r.guards.split(',')
      expect(g.slice(0, 3)).toEqual(['RidersEnabledGuard', 'JwtAuthGuard', 'RiderGuard'])
    }
  })

  it.each(['app', 'business', 'admin', undefined, ['app'], ['admin', 'business']])(
    'RiderGuard refuses a %p token on every rider route with a 401',
    async (aud) => {
      for (const r of riderRoutes) {
        const prisma = { riderProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'r1', userId: 'u1', displayName: 'R', status: 'ACTIVE', mustChangePassword: false }) } }
        const rg = new RiderGuard(prisma as never, new Reflector())
        const c = {
          getHandler: () => r.handler,
          getClass: () => r.controller,
          switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role: UserRole.USER, aud, sid: 's1' } }) }),
        } as unknown as ExecutionContext
        await expect(rg.canActivate(c)).rejects.toThrow(UnauthorizedException)
        // Refused on the token alone: the account is not even looked up.
        expect(prisma.riderProfile.findUnique).not.toHaveBeenCalled()
      }
    },
  )
})

describe('rider routes (P7.0.3)', () => {
  const riderRoutes = routes().filter((r) => r.key.includes(' /rider/'))
  const ctxFor = (r: Route, profile: object | null) => {
    const prisma = { riderProfile: { findUnique: jest.fn().mockResolvedValue(profile) } }
    return {
      rg: new RiderGuard(prisma as never, new Reflector()),
      c: {
        getHandler: () => r.handler,
        getClass: () => r.controller,
        switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role: UserRole.USER, aud: ['delivery'], sid: 's1' } }) }),
      } as unknown as ExecutionContext,
    }
  }
  const profile = (mustChangePassword: boolean) => ({ id: 'r1', userId: 'u1', displayName: 'R', status: 'ACTIVE', mustChangePassword })

  it('only the rider routes exist under /rider, all behind the flag guard first', () => {
    expect(riderRoutes.length).toBe(13)
    for (const r of riderRoutes) expect(r.guards.split(',')[0]).toBe('RidersEnabledGuard')
  })

  it('a delivery token with a changed password reaches every rider route', async () => {
    for (const r of riderRoutes) {
      const { rg, c } = ctxFor(r, profile(false))
      await expect(rg.canActivate(c)).resolves.toBe(true)
    }
  })

  it('mustChangePassword gives 403 everywhere except GET /rider/me, password change and account deletion', async () => {
    const open: string[] = []
    for (const r of riderRoutes) {
      const { rg, c } = ctxFor(r, profile(true))
      try {
        await rg.canActivate(c)
        open.push(r.key)
      } catch (e) {
        expect(e).toBeInstanceOf(ForbiddenException)
      }
    }
    expect(open.sort()).toEqual(['GET /rider/me', 'POST /rider/auth/delete', 'POST /rider/auth/password'])
  })

  it('a suspended rider gets 401 on every rider route', async () => {
    for (const r of riderRoutes) {
      const { rg, c } = ctxFor(r, { ...profile(false), status: 'SUSPENDED' })
      await expect(rg.canActivate(c)).rejects.toThrow(UnauthorizedException)
    }
  })
})

describe('PermissionGuard', () => {
  const route = (perm?: string) => {
    class C {
      h() {}
    }
    if (perm) Reflect.defineMetadata(PERMISSION_KEY, perm, C.prototype.h)
    return { key: 'x', guards: '', handler: C.prototype.h, controller: C } satisfies Route
  }

  it('fails closed on a route with no @Permission', () => {
    expect(guard.canActivate(ctx(route(), { role: UserRole.ADMIN, aud: 'admin' }))).toBe(false)
  })

  it('refuses a request with no user', () => {
    expect(guard.canActivate(ctx(route('places.write')))).toBe(false)
  })

  it('refuses an admin-only permission without an admin-app token, with a 401', () => {
    const r = route('users.manage')
    expect(() => guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: 'app' }))).toThrow(UnauthorizedException)
    // Tokens from before P1.1 carry no audience: the admin signs in again.
    expect(() => guard.canActivate(ctx(r, { role: UserRole.ADMIN }))).toThrow(UnauthorizedException)
    expect(guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: ['admin'] }))).toBe(true)
  })

  it('refuses an admin-only permission to a business token, with a 401, even for an ADMIN', () => {
    const r = route('users.manage')
    expect(() => guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: 'business' }))).toThrow(UnauthorizedException)
    expect(() => guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: ['business'] }))).toThrow(UnauthorizedException)
  })

  it('gives a business token the owner and business permissions an app token has, and staff nothing more', () => {
    for (const perm of ['owner.places', 'business.access', 'claims.submit', 'business.create_draft', 'transfers.respond'])
      for (const role of ROLES)
        expect(guard.canActivate(ctx(route(perm), { role, aud: 'business' }))).toBe(
          guard.canActivate(ctx(route(perm), { role, aud: 'app' })),
        )
    // Field-staff permissions: same as app. Admin-only ones: 401 (above).
    expect(guard.canActivate(ctx(route('places.write'), { role: UserRole.DATA_ENTRY, aud: 'business' }))).toBe(true)
  })

  it('does not tell a non-admin about the audience rule', () => {
    expect(guard.canActivate(ctx(route('users.manage'), { role: UserRole.DATA_ENTRY, aud: 'app' }))).toBe(false)
  })

  it('lets field staff use collection routes from the app', () => {
    expect(guard.canActivate(ctx(route('places.write'), { role: UserRole.DATA_ENTRY, aud: 'app' }))).toBe(true)
    expect(guard.canActivate(ctx(route('places.write'), { role: UserRole.ADMIN, aud: 'app' }))).toBe(true)
  })

  describe('MFA_REQUIRED=on (P1.6)', () => {
    const saved = process.env.MFA_REQUIRED
    beforeEach(() => (process.env.MFA_REQUIRED = 'on'))
    afterEach(() => (saved === undefined ? delete process.env.MFA_REQUIRED : (process.env.MFA_REQUIRED = saved)))

    it('needs a session that passed the second factor for admin-app permissions, with a 401', () => {
      const r = route('users.manage')
      expect(() => guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: 'admin' }))).toThrow('Two-step sign-in required')
      expect(() => guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: 'admin', amr: ['pwd'] }))).toThrow(
        UnauthorizedException,
      )
      expect(guard.canActivate(ctx(r, { role: UserRole.ADMIN, aud: 'admin', amr: ['pwd', 'otp'] }))).toBe(true)
    })

    it('leaves staff permissions alone', () => {
      expect(guard.canActivate(ctx(route('places.write'), { role: UserRole.ADMIN, aud: 'app' }))).toBe(true)
      expect(guard.canActivate(ctx(route('places.write'), { role: UserRole.DATA_ENTRY, aud: 'admin' }))).toBe(true)
    })
  })

  it('does not ask for the second factor while MFA is optional', () => {
    expect(process.env.MFA_REQUIRED).toBeUndefined()
    expect(guard.canActivate(ctx(route('users.manage'), { role: UserRole.ADMIN, aud: 'admin' }))).toBe(true)
  })
})

describe('permission map', () => {
  it('ADMIN holds every staff and admin permission; nobody else holds an admin-app one', () => {
    for (const p of PLATFORM_PERMISSIONS) {
      if (p === 'owner.places' || p === 'business.access') continue
      // Staff never claim a business.
      if (p === 'claims.submit' || p === 'business.create_draft' || p === 'transfers.respond' || p === 'business.mine' || p === 'account.manage' || p === 'ai.use') {
        expect(roleHas(UserRole.ADMIN, p)).toBe(false)
        expect(roleHas(UserRole.DATA_ENTRY, p)).toBe(false)
        continue
      }
      expect(roleHas(UserRole.ADMIN, p)).toBe(true)
    }
    for (const p of ADMIN_AUDIENCE_ONLY)
      for (const role of ROLES) expect(roleHas(role, p)).toBe(role === UserRole.ADMIN)
  })

  it('claims.submit is held by PLACE_OWNER and USER only, and works from the app', () => {
    for (const role of ROLES) expect(roleHas(role, 'claims.submit')).toBe(role === UserRole.PLACE_OWNER || role === UserRole.USER)
    expect(ADMIN_AUDIENCE_ONLY.has('claims.submit')).toBe(false)
  })

  it('business.create_draft is held by PLACE_OWNER and USER only, and works from the app', () => {
    for (const role of ROLES)
      expect(roleHas(role, 'business.create_draft')).toBe(role === UserRole.PLACE_OWNER || role === UserRole.USER)
    expect(ADMIN_AUDIENCE_ONLY.has('business.create_draft')).toBe(false)
  })

  it('transfers.respond is held by PLACE_OWNER and USER only, and works from the app', () => {
    for (const role of ROLES)
      expect(roleHas(role, 'transfers.respond')).toBe(role === UserRole.PLACE_OWNER || role === UserRole.USER)
    expect(ADMIN_AUDIENCE_ONLY.has('transfers.respond')).toBe(false)
  })

  it('account.manage (ADR-062) is held by PLACE_OWNER and USER only: never staff, never a delivery token', () => {
    for (const role of ROLES)
      expect(roleHas(role, 'account.manage')).toBe(role === UserRole.PLACE_OWNER || role === UserRole.USER)
    expect(ADMIN_AUDIENCE_ONLY.has('account.manage')).toBe(false)
  })

  it('ai.use is held by PLACE_OWNER and USER only: never staff, and not admin-audience-only (the route also needs aud=app)', () => {
    for (const role of ROLES) expect(roleHas(role, 'ai.use')).toBe(role === UserRole.PLACE_OWNER || role === UserRole.USER)
    expect(ADMIN_AUDIENCE_ONLY.has('ai.use')).toBe(false)
  })

  it('plan.manage is ADMIN only, from the admin app', () => {
    for (const role of ROLES) expect(roleHas(role, 'plan.manage')).toBe(role === UserRole.ADMIN)
    expect(ADMIN_AUDIENCE_ONLY.has('plan.manage')).toBe(true)
  })

  it('transfers.decide is ADMIN only, from the admin app', () => {
    for (const role of ROLES) expect(roleHas(role, 'transfers.decide')).toBe(role === UserRole.ADMIN)
    expect(ADMIN_AUDIENCE_ONLY.has('transfers.decide')).toBe(true)
  })

  it('USER holds nothing but claims.submit, business.create_draft, transfers.respond, business.mine account.manage and ai.use', () => {
    for (const p of PLATFORM_PERMISSIONS)
      expect(roleHas(UserRole.USER, p)).toBe(
        p === 'claims.submit' || p === 'business.create_draft' || p === 'transfers.respond' || p === 'business.mine' || p === 'account.manage' || p === 'ai.use',
      )
    expect(roleHas(undefined, 'places.write')).toBe(false)
  })
})

describe('admin rider and delivery routes (P7.0.4)', () => {
  const adminRoutes = routes().filter((r) => r.key.includes(' /platform/riders') || r.key.includes(' /platform/delivery/'))

  it('has the 5 rider, 6 task and 8 request routes, flag guard first, then JWT, then permission', () => {
    expect(adminRoutes.length).toBe(19)
    for (const r of adminRoutes) expect(r.guards.split(',').slice(0, 3)).toEqual(['RidersEnabledGuard', 'JwtAuthGuard', 'PermissionGuard'])
  })

  it.each(['riders.manage', 'delivery.manage', 'delivery.dispatch', 'delivery.cancel'] as const)('%s is ADMIN only and needs an admin-app token', (perm) => {
    expect(ADMIN_AUDIENCE_ONLY.has(perm)).toBe(true)
    expect(ROLES.filter((role) => roleHas(role, perm))).toEqual([UserRole.ADMIN])
  })

  it('every one of them admits only an ADMIN with an admin token (never app, business, delivery)', () => {
    for (const r of adminRoutes) {
      expect(ROLES.filter((role) => admits(r, role, 'admin'))).toEqual([UserRole.ADMIN])
      for (const aud of ['app', 'business', 'delivery']) expect(ROLES.filter((role) => admits(r, role, aud))).toEqual([])
    }
  })
})
