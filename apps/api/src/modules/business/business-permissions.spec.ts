import { BusinessRole, MembershipStatus } from '@prisma/client'
import {
  allows,
  BRANCH_LIMITED_ROLES,
  type BusinessPermission,
} from './business-permissions'

const R = BusinessRole
const active = (role: BusinessRole, placeIds: string[] = []) => ({
  role,
  status: MembershipStatus.ACTIVE,
  placeIds,
})

describe('business permissions (identity-access §3)', () => {
  // The table in docs/architecture/identity-access.md §3, row by row.
  const table: [BusinessPermission, BusinessRole[]][] = [
    [
      'business.view',
      [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.EDITOR, R.STAFF, R.VIEWER],
    ],
    ['business.edit', [R.OWNER, R.ADMIN]],
    ['branch.edit', [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.EDITOR]],
    ['catalog.edit', [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.EDITOR]],
    ['orders.handle', [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.STAFF]],
    ['deliveries.view', [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.EDITOR, R.STAFF, R.VIEWER]],
    ['deliveries.request', [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.STAFF]],
    ['deliveries.cancel', [R.OWNER, R.ADMIN, R.BRANCH_MANAGER, R.STAFF]],
    ['branches.add', [R.OWNER, R.ADMIN]],
    ['members.manage', [R.OWNER, R.ADMIN]],
    ['roles.change', [R.OWNER, R.ADMIN]],
    ['ownership.transfer', [R.OWNER]],
    ['business.archive', [R.OWNER]],
    ['business.hide', [R.OWNER]],
  ]

  it.each(table)('%s is granted to exactly %j', (permission, granted) => {
    for (const role of Object.values(R)) {
      expect([role, allows(active(role), permission)]).toEqual([
        role,
        granted.includes(role),
      ])
    }
  })

  it.each([
    MembershipStatus.INVITED,
    MembershipStatus.SUSPENDED,
    MembershipStatus.REMOVED,
  ])('grants nothing to a %s membership, even an Owner', (status) => {
    for (const [permission] of table) {
      expect(allows({ role: R.OWNER, status, placeIds: [] }, permission)).toBe(
        false,
      )
    }
  })

  describe('branch limits', () => {
    it.each([...BRANCH_LIMITED_ROLES])(
      'a %s limited to p1 acts on p1 only',
      (role) => {
        const perm: BusinessPermission =
          role === R.STAFF ? 'orders.handle' : 'branch.edit'
        expect(allows(active(role, ['p1']), perm, 'p1')).toBe(true)
        expect(allows(active(role, ['p1']), perm, 'p2')).toBe(false)
      },
    )

    it('no limit covers every branch', () => {
      expect(allows(active(R.EDITOR), 'branch.edit', 'any-place')).toBe(true)
    })

    it('a business-level check (no branch named) passes for a limited member', () => {
      expect(allows(active(R.EDITOR, ['p1']), 'business.view')).toBe(true)
    })

    it('a limit never adds a permission the role lacks', () => {
      expect(allows(active(R.VIEWER, ['p1']), 'branch.edit', 'p1')).toBe(false)
    })

    it('only Branch Managers, Editors and Staff can be limited', () => {
      expect([...BRANCH_LIMITED_ROLES].sort()).toEqual(
        [R.BRANCH_MANAGER, R.EDITOR, R.STAFF].sort(),
      )
    })
  })
})
