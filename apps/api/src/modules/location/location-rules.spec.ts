import { EvidenceKind, EvidenceSource, LocationTargetType, UserRole } from '@prisma/client'
import { ADMIN_AUDIENCE_ONLY, PLATFORM_PERMISSIONS, roleHas } from '../auth/permissions'
import {
  DISPUTE_DISTANCE_M,
  FIELDS_BY_TARGET,
  effectiveProposal,
  evidencePoint,
  sourceForEvidence,
  submitProblem,
} from './location-rules'

const KINDS = Object.values(EvidenceKind)
const SOURCES = Object.values(EvidenceSource)
const TARGETS = Object.values(LocationTargetType)
const ROLES: (UserRole | null)[] = [...Object.values(UserRole), null]

describe('location rules (BL2a)', () => {
  it('the permission table, exhaustively: exactly these source / kind / target / role combinations are allowed', () => {
    const allowed: string[] = []
    for (const source of SOURCES)
      for (const kind of KINDS)
        for (const target of TARGETS)
          for (const role of ROLES)
            if (submitProblem(source, kind, target, role) === null)
              allowed.push(`${source}/${kind}/${target}/${role}`)
    const expected: string[] = []
    for (const target of TARGETS) {
      for (const role of [UserRole.DATA_ENTRY, UserRole.ADMIN])
        for (const kind of ['FIELD_GPS_AT_DOOR', 'STOREFRONT_PHOTO', 'PHONE_CONFIRMATION'])
          expected.push(`COLLECTOR/${kind}/${target}/${role}`)
      for (const kind of ['ADMIN_CHECK', 'PHONE_CONFIRMATION', 'STOREFRONT_PHOTO'])
        expected.push(`ADMIN/${kind}/${target}/ADMIN`)
    }
    for (const kind of ['OWNER_PIN', 'CLAIM_PHOTO', 'STOREFRONT_PHOTO'])
      expected.push(`OWNER/${kind}/PLACE/PLACE_OWNER`)
    expected.push('COMMUNITY/CORRECTION_REPORT/PLACE/null')
    expect(allowed.sort()).toEqual(expected.sort())
  })

  it('an owner cannot submit as staff, and a USER or staff cannot submit as an owner', () => {
    expect(submitProblem('COLLECTOR', 'FIELD_GPS_AT_DOOR', 'PLACE', UserRole.PLACE_OWNER)).not.toBeNull()
    expect(submitProblem('ADMIN', 'ADMIN_CHECK', 'PLACE', UserRole.PLACE_OWNER)).not.toBeNull()
    expect(submitProblem('OWNER', 'OWNER_PIN', 'PLACE', UserRole.USER)).not.toBeNull()
    expect(submitProblem('OWNER', 'OWNER_PIN', 'PLACE', UserRole.DATA_ENTRY)).not.toBeNull()
  })

  it('location.review and corrections.review: ADMIN only, and only from the admin app', () => {
    for (const p of ['location.review', 'corrections.review'] as const) {
      expect(PLATFORM_PERMISSIONS).toContain(p)
      expect(ADMIN_AUDIENCE_ONLY.has(p)).toBe(true)
      expect(roleHas(UserRole.ADMIN, p)).toBe(true)
      for (const r of [UserRole.DATA_ENTRY, UserRole.PLACE_OWNER, UserRole.USER]) expect(roleHas(r, p)).toBe(false)
      expect(roleHas(undefined, p)).toBe(false)
    }
  })

  it('the dispute threshold is 50 m', () => expect(DISPUTE_DISTANCE_M).toBe(50))

  it('a pin is accepted as FIELD_GPS, OWNER_PIN or CORRECTION by kind, otherwise ADMIN_PIN', () => {
    expect(sourceForEvidence('FIELD_GPS_AT_DOOR')).toBe('FIELD_GPS')
    expect(sourceForEvidence('OWNER_PIN')).toBe('OWNER_PIN')
    expect(sourceForEvidence('CORRECTION_REPORT')).toBe('CORRECTION')
    expect(sourceForEvidence('ADMIN_CHECK')).toBe('ADMIN_PIN')
    expect(sourceForEvidence('PHONE_CONFIRMATION')).toBe('ADMIN_PIN')
  })

  it('the effective proposal is `proposed`, or the evidence point for point kinds; a photo point is not a proposal', () => {
    expect(effectiveProposal({ kind: 'OWNER_PIN', lat: 1, lng: 2, proposed: null })).toEqual({ lat: 1, lng: 2 })
    expect(effectiveProposal({ kind: 'OWNER_PIN', lat: 1, lng: 2, proposed: { street: 'x', lat: 5, lng: 6 } })).toEqual({ street: 'x', lat: 5, lng: 6 })
    expect(effectiveProposal({ kind: 'STOREFRONT_PHOTO', lat: 1, lng: 2, proposed: null })).toEqual({})
    expect(evidencePoint({ kind: 'ADMIN_CHECK', lat: null, lng: null, proposed: { lat: 3, lng: 4 } })).toEqual({ lat: 3, lng: 4 })
    expect(evidencePoint({ kind: 'ADMIN_CHECK', lat: null, lng: null, proposed: null })).toBeNull()
  })

  it('an entrance proposal can only carry a point; a building cannot take access notes or links', () => {
    expect(FIELDS_BY_TARGET.ENTRANCE).toEqual(['lat', 'lng'])
    expect(FIELDS_BY_TARGET.BUILDING).not.toContain('accessNotes')
    expect(FIELDS_BY_TARGET.BUILDING).not.toContain('buildingId')
    expect(FIELDS_BY_TARGET.PLACE).toEqual(expect.arrayContaining(['buildingId', 'floorId', 'unitId', 'entranceId', 'accessNotes']))
  })
})
