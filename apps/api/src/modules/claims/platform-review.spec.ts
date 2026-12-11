import 'reflect-metadata'
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { Test } from '@nestjs/testing'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PrismaService } from '../../prisma.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PERMISSION_KEY } from '../auth/permission.decorator'
import { PermissionGuard } from '../auth/permission.guard'
import { ADMIN_AUDIENCE_ONLY, roleHas } from '../auth/permissions'
import { changeBranchStatus, markVerified, transitionBusiness } from '../business/lifecycle'
import { joinBusiness, upgradeToPlaceOwner } from '../business/memberships'
import { EvidenceService } from './evidence.service'
import { ApproveClaimDto, MoreInfoDto, PhoneCheckDto, RejectClaimDto, ReviewListQueryDto } from './platform-claims.dto'
import { PlatformClaimsController } from './platform-claims.controller'
import { OTHER_APPROVED_NOTE, PlatformClaimsService } from './platform-claims.service'
import { OnlineClaimsGuard } from './online-claims.guard'

jest.mock('../business/lifecycle', () => ({
  ...jest.requireActual('../business/lifecycle'),
  transitionBusiness: jest.fn(),
  markVerified: jest.fn(),
  changeBranchStatus: jest.fn(),
}))
jest.mock('../business/memberships', () => ({
  ...jest.requireActual('../business/memberships'),
  joinBusiness: jest.fn(),
  lockBusiness: jest.fn(),
  upgradeToPlaceOwner: jest.fn(),
}))

const OFFICER = 'officer-1'
const NOW = new Date('2026-12-10T12:00:00Z')
const req = { user: { sub: OFFICER } } as never

/** One row that satisfies both the action loader and the detail query. */
const claimRow = (over: Record<string, unknown> = {}, biz: Record<string, unknown> = {}) => ({
  id: 'c1',
  status: 'PENDING',
  channel: 'ONLINE',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  updatedAt: new Date('2026-12-02T10:00:00Z'),
  phoneCheck: 'NOT_DONE',
  distanceM: 40,
  photoLat: 30.0004,
  photoLng: 31,
  photoAccuracyM: 8,
  photoTakenAt: new Date('2026-12-01T09:59:00Z'),
  photoKey: 'evidence/u1/secret-key.jpg',
  exifLat: 30.0004,
  exifLng: 31,
  evidenceDeletedAt: null,
  note: 'I am the owner',
  infoRequest: null,
  reason: null,
  decidedAt: null,
  decidedBy: null,
  businessId: 'b1',
  placeId: 'p1',
  claimantId: 'u1',
  business: { id: 'b1', name: 'Biz', nameAr: null, status: 'ACTIVE', verification: 'UNVERIFIED', version: 4, ...biz },
  place: {
    id: 'p1',
    name: 'Biz branch',
    nameAr: null,
    lat: 30,
    lng: 31,
    phone: '+20212345678',
    area: { id: 'a1', nameEn: 'Faqous', nameAr: 'فاقوس', status: 'LIVE' },
  },
  claimant: { id: 'u1', phone: '+201012345678' },
  ...over,
})
const draftRow = (over: Record<string, unknown> = {}) =>
  claimRow(over, { status: 'DRAFT', verification: 'PENDING' })

describe('Officer review routes (P2.7)', () => {
  const prisma = {
    claimRequest: { findUnique: jest.fn(), findMany: jest.fn(), updateMany: jest.fn(), count: jest.fn() },
    businessMembership: { findFirst: jest.fn() },
    ownershipTransfer: { findFirst: jest.fn(), create: jest.fn() },
    business: { updateMany: jest.fn() },
    place: { findUnique: jest.fn(), findMany: jest.fn() },
    auditEvent: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
    $transaction: jest.fn(),
  }
  let controller: PlatformClaimsController
  const audits = () => prisma.auditEvent.create.mock.calls.map((c) => c[0].data)
  const actions = () => audits().map((a) => a.action)

  beforeEach(async () => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma))
    prisma.claimRequest.findUnique.mockResolvedValue(claimRow())
    prisma.claimRequest.updateMany.mockResolvedValue({ count: 1 })
    prisma.claimRequest.findMany.mockResolvedValue([])
    prisma.businessMembership.findFirst.mockResolvedValue(null)
    prisma.ownershipTransfer.findFirst.mockResolvedValue(null)
    prisma.ownershipTransfer.create.mockResolvedValue({ id: 't1' })
    prisma.business.updateMany.mockResolvedValue({ count: 1 })
    prisma.place.findMany.mockResolvedValue([])
    prisma.auditEvent.findMany.mockResolvedValue([])
    prisma.auditEvent.findFirst.mockResolvedValue(null)
    const mod = await Test.createTestingModule({
      controllers: [PlatformClaimsController],
      providers: [
        PlatformClaimsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EvidenceService, useValue: {} },
      ],
    }).compile()
    controller = mod.get(PlatformClaimsController)
  })

  describe('list and counts', () => {
    const listRow = (id: string, over: Record<string, unknown> = {}, biz: Record<string, unknown> = {}) => {
      const { business, place, claimant, ...rest } = claimRow({ id, ...over }, biz)
      return { ...rest, business, place, claimant }
    }

    it('defaults to open statuses, oldest first, and filters claims vs drafts by business status', async () => {
      await controller.list({})
      let args = prisma.claimRequest.findMany.mock.calls[0][0]
      expect(args.where).toEqual({ status: { in: ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'] } })
      expect(args.orderBy).toEqual([{ createdAt: 'asc' }, { id: 'asc' }])

      await controller.list({ kind: 'draft', status: 'APPROVED' as never })
      args = prisma.claimRequest.findMany.mock.calls[1][0]
      expect(args.where).toEqual({ status: 'APPROVED', business: { status: 'DRAFT' } })

      await controller.list({ kind: 'claim' })
      args = prisma.claimRequest.findMany.mock.calls[2][0]
      expect(args.where.business).toEqual({ status: { not: 'DRAFT' } })
    })

    it('pages with a cursor: one extra row tells there is a next page', async () => {
      prisma.claimRequest.findMany.mockResolvedValue([listRow('c1'), listRow('c2'), listRow('c3')])
      const page = await controller.list({ limit: 2, cursor: 'c0' })
      expect(prisma.claimRequest.findMany.mock.calls[0][0]).toMatchObject({
        take: 3,
        cursor: { id: 'c0' },
        skip: 1,
      })
      expect(page.data.map((r) => r.id)).toEqual(['c1', 'c2'])
      expect(page.nextCursor).toBe('c2')

      prisma.claimRequest.findMany.mockResolvedValue([listRow('c3')])
      expect((await controller.list({ limit: 2 })).nextCursor).toBeNull()
    })

    it('rows carry kind, masked claimant phone, distance and warnings', async () => {
      prisma.claimRequest.findMany.mockResolvedValue([
        listRow('c1', { distanceM: 500, photoLat: 30.01, exifLat: null, exifLng: null }),
        listRow('c2', { channel: 'CARD', photoLat: null, photoLng: null, exifLat: null, exifLng: null, distanceM: null }, { status: 'DRAFT' }),
      ])
      const { data } = await controller.list({})
      expect(data[0]).toMatchObject({
        id: 'c1',
        kind: 'claim',
        claimant: { id: 'u1', phoneMasked: '+20 10•••••678' },
        distanceM: 500,
        warnings: expect.arrayContaining(['gps-far', 'exif-missing']),
      })
      expect(data[1]).toMatchObject({ kind: 'draft', warnings: [] })
      expect(JSON.stringify(data)).not.toContain('+201012345678')
      expect(JSON.stringify(data)).not.toContain('secret-key')
    })

    it('counts open claims and open drafts separately', async () => {
      prisma.claimRequest.count.mockResolvedValueOnce(3).mockResolvedValueOnce(2)
      await expect(controller.counts()).resolves.toEqual({ data: { claims: 3, drafts: 2 } })
      const wheres = prisma.claimRequest.count.mock.calls.map((c) => c[0].where)
      expect(wheres[0].business).toEqual({ status: { not: 'DRAFT' } })
      expect(wheres[1].business).toEqual({ status: 'DRAFT' })
      expect(wheres[0].status).toEqual({ in: ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'] })
    })
  })

  describe('detail', () => {
    it('returns the full place phone, masks the claimant, never the photo key, and the business version', async () => {
      const { data } = await controller.get('c1')
      expect(data.place).toMatchObject({ phone: '+20212345678', lat: 30, lng: 31, area: { id: 'a1', name: 'Faqous', status: 'LIVE' } })
      expect(data.claimant).toEqual({ id: 'u1', phoneMasked: '+20 10•••••678' })
      expect(data.business.version).toBe(4)
      expect(data.evidence).toMatchObject({ hasPhoto: true, deleted: false, gpsM: expect.any(Number), warnings: [] })
      const json = JSON.stringify(data)
      expect(json).not.toContain('secret-key')
      expect(json).not.toContain('photoKey')
      expect(json).not.toContain('+201012345678')
    })

    it('reports a deleted photo, lists other open claims, and returns the business history', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ evidenceDeletedAt: new Date() }))
      prisma.claimRequest.findMany.mockResolvedValue([
        { id: 'c2', status: 'UNDER_REVIEW', createdAt: NOW, claimant: { id: 'u2', phone: '+201112345679' } },
      ])
      prisma.auditEvent.findMany.mockResolvedValue([
        { id: 'e1', at: NOW, actorId: 'x', actorDomain: 'business', action: 'business.updated', reason: null, before: { a: 1 }, after: { a: 2 } },
      ])
      const { data } = await controller.get('c1')
      expect(data.evidence).toMatchObject({ hasPhoto: false, deleted: true })
      expect(data.otherOpenClaims).toEqual([
        { id: 'c2', status: 'UNDER_REVIEW', createdAt: NOW.toISOString(), claimant: { id: 'u2', phoneMasked: '+20 11•••••679' } },
      ])
      expect(data.history).toEqual([expect.objectContaining({ id: 'e1', action: 'business.updated', after: { a: 2 } })])
      expect(prisma.claimRequest.findMany.mock.calls[0][0].where).toMatchObject({
        businessId: 'b1',
        id: { not: 'c1' },
      })
      expect(prisma.auditEvent.findMany.mock.calls[0][0]).toMatchObject({
        where: { entityType: 'Business', entityId: 'b1' },
        take: 50,
      })
      expect(prisma.auditEvent.findFirst).not.toHaveBeenCalled() // not a draft
      expect(data.dismissedMatches).toEqual([])
    })

    it('resolves a draft’s dismissed duplicates from the creation audit, skipping missing places', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(draftRow())
      prisma.auditEvent.findFirst.mockResolvedValue({ after: { notDuplicateOf: ['p9', 'gone', 'p8'] } })
      prisma.place.findMany.mockResolvedValue([
        { id: 'p8', name: 'Eight', nameAr: null, lat: 1, lng: 2 },
        { id: 'p9', name: 'Nine', nameAr: 'تسعة', lat: 3, lng: 4 },
      ])
      const { data } = await controller.get('c1')
      expect(data.kind).toBe('draft')
      expect(data.dismissedMatches.map((m) => m.id)).toEqual(['p9', 'p8'])
      expect(data.dismissedMatches[0]).toEqual({ id: 'p9', name: 'Nine', nameAr: 'تسعة', lat: 3, lng: 4 })
      expect(prisma.auditEvent.findFirst.mock.calls[0][0].where).toMatchObject({ action: 'business.draft_created' })
    })

    it('links the transfer the claim opened, or null', async () => {
      expect((await controller.get('c1')).data.transferId).toBeNull()
      prisma.ownershipTransfer.findFirst.mockResolvedValue({ id: 't9' })
      expect((await controller.get('c1')).data.transferId).toBe('t9')
      expect(prisma.ownershipTransfer.findFirst.mock.calls[1][0].where).toEqual({ claimId: 'c1' })
    })

    it('404s on a missing claim', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(null)
      await expect(controller.get('nope')).rejects.toBeInstanceOf(NotFoundException)
    })
  })

  describe('start-review', () => {
    it('moves PENDING to UNDER_REVIEW with a guarded update and an audit', async () => {
      await controller.startReview(req, 'c1')
      expect(prisma.claimRequest.updateMany).toHaveBeenCalledWith({
        where: { id: 'c1', status: { in: ['PENDING'] } },
        data: { status: 'UNDER_REVIEW' },
      })
      expect(audits()[0]).toMatchObject({
        actorId: OFFICER,
        actorDomain: 'platform',
        action: 'claim.review_started',
        entityId: 'c1',
        before: { status: 'PENDING' },
        after: { status: 'UNDER_REVIEW' },
      })
    })

    it.each(['UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN'])('refuses %s with 409', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status }))
      await expect(controller.startReview(req, 'c1')).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
    })

    it('409s when a concurrent change wins, and 404s when missing', async () => {
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 0 })
      await expect(controller.startReview(req, 'c1')).rejects.toBeInstanceOf(ConflictException)
      prisma.claimRequest.findUnique.mockResolvedValue(null)
      await expect(controller.startReview(req, 'c1')).rejects.toBeInstanceOf(NotFoundException)
    })
  })

  describe('more-info', () => {
    it.each(['PENDING', 'UNDER_REVIEW'])('from %s sets the request and the status', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status }))
      await controller.moreInfo(req, 'c1', { text: 'Send a clearer photo' })
      const call = prisma.claimRequest.updateMany.mock.calls[0][0]
      expect(call.where.status.in.sort()).toEqual(['PENDING', 'UNDER_REVIEW'])
      expect(call.data).toEqual({ status: 'MORE_INFO_REQUIRED', infoRequest: 'Send a clearer photo' })
      expect(audits()[0]).toMatchObject({
        action: 'claim.info_requested',
        before: { status },
        after: { status: 'MORE_INFO_REQUIRED', infoRequest: 'Send a clearer photo' },
      })
    })

    it.each(['MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN'])('refuses %s with 409', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status }))
      await expect(controller.moreInfo(req, 'c1', { text: 'x' })).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })
  })

  describe('phone-check', () => {
    it.each(['CONFIRMED', 'NO_ANSWER', 'DENIED'] as const)('records %s while open, with before and after', async (result) => {
      await controller.phoneCheck(req, 'c1', { result })
      expect(prisma.claimRequest.updateMany.mock.calls[0][0]).toEqual({
        where: { id: 'c1', status: { in: ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'] } },
        data: { phoneCheck: result },
      })
      expect(audits()[0]).toMatchObject({
        action: 'claim.phone_checked',
        before: { phoneCheck: 'NOT_DONE' },
        after: { phoneCheck: result },
      })
    })

    it('appends a note after the claimant’s own message', async () => {
      await controller.phoneCheck(req, 'c1', { result: 'DENIED', note: 'Says they never heard of it' })
      const note = prisma.claimRequest.updateMany.mock.calls[0][0].data.note as string
      expect(note.startsWith('I am the owner')).toBe(true)
      expect(note).toContain('Says they never heard of it')
    })

    it.each(['APPROVED', 'REJECTED', 'WITHDRAWN'])('is refused on a %s claim', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status }))
      await expect(controller.phoneCheck(req, 'c1', { result: 'CONFIRMED' })).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
    })
  })

  describe('approve a claim', () => {
    const confirmed = () => prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ phoneCheck: 'CONFIRMED' }))

    it('makes the claimant Owner, verifies, upgrades the role and audits, in one transaction', async () => {
      confirmed()
      await controller.approve(req, 'c1', { note: 'Called, all good' })
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
      const move = prisma.claimRequest.updateMany.mock.calls[0][0]
      expect(move.where.id).toBe('c1')
      expect(move.where.status.in.sort()).toEqual(['PENDING', 'UNDER_REVIEW'])
      expect(move.data).toMatchObject({ status: 'APPROVED', decidedById: OFFICER })
      expect(move.data.decidedAt).toBeInstanceOf(Date)
      expect(move.data.note).toContain('I am the owner')
      expect(move.data.note).toContain('Called, all good')
      expect(joinBusiness).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({ businessId: 'b1', userId: 'u1', role: 'OWNER', source: 'ONLINE_CLAIM', placeIds: [] }),
      )
      expect(markVerified).toHaveBeenCalledWith(prisma, expect.objectContaining({ businessId: 'b1' }))
      expect(upgradeToPlaceOwner).toHaveBeenCalledWith(prisma, 'u1', { id: OFFICER, domain: 'platform' }, expect.any(String))
      expect(transitionBusiness).not.toHaveBeenCalled()
      expect(actions()).toEqual(['claim.approved'])
      expect(audits()[0]).toMatchObject({ actorId: OFFICER, actorDomain: 'platform', entityId: 'c1' })
    })

    it('requires a confirmed phone check when the place lists a phone (422 PHONE_CHECK_REQUIRED)', async () => {
      for (const phoneCheck of ['NOT_DONE', 'NO_ANSWER', 'DENIED']) {
        prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ phoneCheck }))
        const err = await controller.approve(req, 'c1', {}).catch((e) => e)
        expect(err).toBeInstanceOf(UnprocessableEntityException)
        expect(err.getResponse()).toMatchObject({ code: 'PHONE_CHECK_REQUIRED' })
      }
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
      expect(joinBusiness).not.toHaveBeenCalled()
    })

    it('needs no phone check when the place lists no phone', async () => {
      const row = claimRow()
      row.place.phone = null as never
      prisma.claimRequest.findUnique.mockResolvedValue(row)
      await controller.approve(req, 'c1', {})
      expect(joinBusiness).toHaveBeenCalled()
    })

    it('on a business with an active Owner: approves the claim, creates NO membership, opens a DISPUTED transfer', async () => {
      confirmed()
      prisma.businessMembership.findFirst.mockResolvedValue({ userId: 'owner-1' })
      await controller.approve(req, 'c1', {})
      expect(prisma.businessMembership.findFirst.mock.calls[0][0].where).toMatchObject({ role: 'OWNER', status: 'ACTIVE' })
      expect(prisma.claimRequest.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'APPROVED', decidedById: OFFICER })
      expect(joinBusiness).not.toHaveBeenCalled()
      expect(upgradeToPlaceOwner).not.toHaveBeenCalled()
      expect(markVerified).not.toHaveBeenCalled()
      expect(prisma.ownershipTransfer.create).toHaveBeenCalledTimes(1)
      expect(prisma.ownershipTransfer.create.mock.calls[0][0].data).toEqual({
        businessId: 'b1',
        fromUserId: 'owner-1',
        toUserId: 'u1',
        status: 'DISPUTED',
        previousOwnerStays: true,
        claimId: 'c1',
        reason: 'Claim on an owned business',
      })
      expect(actions()).toEqual(['transfer.disputed', 'claim.approved'])
      expect(audits()[0]).toMatchObject({ entityType: 'OwnershipTransfer', entityId: 't1', actorId: OFFICER, actorDomain: 'platform' })
    })

    it('on an owned business with a transfer already open: 409 TRANSFER_OPEN and nothing changes', async () => {
      confirmed()
      prisma.businessMembership.findFirst.mockResolvedValue({ userId: 'owner-1' })
      prisma.ownershipTransfer.findFirst.mockResolvedValue({ id: 'tOpen' })
      const err = await controller.approve(req, 'c1', {}).catch((e) => e)
      expect(err).toBeInstanceOf(ConflictException)
      expect(err.getResponse()).toMatchObject({ code: 'TRANSFER_OPEN' })
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
      expect(prisma.ownershipTransfer.create).not.toHaveBeenCalled()
      expect(joinBusiness).not.toHaveBeenCalled()
      expect(audits()).toEqual([])
    })

    it('a claimant who is already the Owner: 409 ALREADY_OWNER', async () => {
      confirmed()
      prisma.businessMembership.findFirst.mockResolvedValue({ userId: 'u1' })
      const err = await controller.approve(req, 'c1', {}).catch((e) => e)
      expect(err.getResponse()).toMatchObject({ code: 'ALREADY_OWNER' })
      expect(prisma.ownershipTransfer.create).not.toHaveBeenCalled()
    })

    it('on an owned business the other open claims are still held for review', async () => {
      confirmed()
      prisma.businessMembership.findFirst.mockResolvedValue({ userId: 'owner-1' })
      prisma.claimRequest.findMany.mockResolvedValueOnce([{ id: 'c2', status: 'PENDING', note: null }])
      await controller.approve(req, 'c1', {})
      expect(actions()).toEqual(['transfer.disputed', 'claim.held_for_review', 'claim.approved'])
    })

    it('moves every other open claim on the business to UNDER_REVIEW with a note, each audited', async () => {
      confirmed()
      // the first findMany is the sweep; the detail's own query gets []
      prisma.claimRequest.findMany.mockResolvedValueOnce([
        { id: 'c2', status: 'PENDING', note: 'my shop' },
        { id: 'c3', status: 'MORE_INFO_REQUIRED', note: null },
      ])
      await controller.approve(req, 'c1', {})
      expect(prisma.claimRequest.findMany.mock.calls[0][0].where).toMatchObject({
        businessId: 'b1',
        id: { not: 'c1' },
        status: { in: ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'] },
      })
      const held = prisma.claimRequest.updateMany.mock.calls.slice(1).map((c) => c[0])
      expect(held.map((r) => r.where)).toEqual([
        { id: 'c2', status: 'PENDING' },
        { id: 'c3', status: 'MORE_INFO_REQUIRED' },
      ])
      for (const r of held) {
        expect(r.data.status).toBe('UNDER_REVIEW')
        expect(r.data.note).toContain(OTHER_APPROVED_NOTE)
        expect(r.data).not.toHaveProperty('decidedAt')
        expect(r.data).not.toHaveProperty('reason')
      }
      expect(held[0].data.note.startsWith('my shop')).toBe(true) // the claimant's words are kept
      expect(actions()).toEqual(['claim.held_for_review', 'claim.held_for_review', 'claim.approved'])
      expect(audits()[0]).toMatchObject({ entityId: 'c2', before: { status: 'PENDING' }, after: { status: 'UNDER_REVIEW' } })
    })

    it('a retried approval of an already approved claim is a no-op', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status: 'APPROVED' }))
      await expect(controller.approve(req, 'c1', {})).resolves.toBeDefined()
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
      expect(joinBusiness).not.toHaveBeenCalled()
      expect(actions()).toEqual([])
    })

    it('skips another claim that its claimant withdrew a moment ago', async () => {
      confirmed()
      prisma.claimRequest.findMany.mockResolvedValueOnce([{ id: 'c2', status: 'PENDING' }])
      prisma.claimRequest.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
      await controller.approve(req, 'c1', {})
      expect(actions()).toEqual(['claim.approved'])
    })

    it('two approvals at once: one succeeds, the other gets 409 and creates nothing', async () => {
      confirmed()
      prisma.claimRequest.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
      const results = await Promise.allSettled([
        controller.approve(req, 'c1', {}),
        controller.approve({ user: { sub: 'officer-2' } } as never, 'c1', {}),
      ])
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
      expect(failed.reason).toBeInstanceOf(ConflictException)
      expect(joinBusiness).toHaveBeenCalledTimes(1)
      expect(actions().filter((a) => a === 'claim.approved')).toHaveLength(1)
    })

    it.each(['REJECTED', 'WITHDRAWN', 'MORE_INFO_REQUIRED'])('refuses a %s claim with 409', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status, phoneCheck: 'CONFIRMED' }))
      await expect(controller.approve(req, 'c1', {})).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
    })

    it('approves from UNDER_REVIEW and 404s a missing claim', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status: 'UNDER_REVIEW', phoneCheck: 'CONFIRMED' }))
      await controller.approve(req, 'c1', {})
      expect(joinBusiness).toHaveBeenCalled()
      prisma.claimRequest.findUnique.mockResolvedValue(null)
      await expect(controller.approve(req, 'zzz', {})).rejects.toBeInstanceOf(NotFoundException)
    })
  })

  describe('approve a draft', () => {
    it('activates the business and its branch, verifies, and needs no phone check or membership', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(draftRow())
      await controller.approve(req, 'c1', {})
      const platform = { id: OFFICER, domain: 'platform' }
      expect(transitionBusiness).toHaveBeenCalledWith(prisma, expect.objectContaining({
        businessId: 'b1',
        version: 4,
        change: { kind: 'status', to: 'ACTIVE' },
        actor: platform,
      }))
      expect(markVerified).toHaveBeenCalledWith(prisma, expect.objectContaining({ businessId: 'b1', actor: platform }))
      expect(changeBranchStatus).toHaveBeenCalledWith(prisma, expect.objectContaining({
        businessId: 'b1',
        placeId: 'p1',
        to: 'ACTIVE',
        actor: platform,
      }))
      expect(joinBusiness).not.toHaveBeenCalled()
      expect(upgradeToPlaceOwner).not.toHaveBeenCalled()
      expect(prisma.businessMembership.findFirst).not.toHaveBeenCalled()
      expect(actions()).toEqual(['business.draft_approved', 'claim.approved'])
      expect(audits()[0]).toMatchObject({
        entityType: 'Business',
        after: { status: 'ACTIVE', verification: 'VERIFIED', branchStatus: 'ACTIVE' },
      })
    })

    it('does not auto-reject anything and loses cleanly to a concurrent decision', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(draftRow())
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 0 })
      await expect(controller.approve(req, 'c1', {})).rejects.toBeInstanceOf(ConflictException)
      expect(transitionBusiness).not.toHaveBeenCalled()
      expect(changeBranchStatus).not.toHaveBeenCalled()
    })
  })

  describe('reject', () => {
    it('rejects a claim with the reason, deciding officer and time, leaving the business alone', async () => {
      await controller.reject(req, 'c1', { reason: 'Photo is of another shop' })
      const call = prisma.claimRequest.updateMany.mock.calls[0][0]
      expect(call.where.status.in.sort()).toEqual(['MORE_INFO_REQUIRED', 'PENDING', 'UNDER_REVIEW'])
      expect(call.data).toMatchObject({ status: 'REJECTED', decidedById: OFFICER, reason: 'Photo is of another shop' })
      expect(call.data.decidedAt).toBeInstanceOf(Date)
      expect(prisma.business.updateMany).not.toHaveBeenCalled()
      expect(actions()).toEqual(['claim.rejected'])
      expect(audits()[0]).toMatchObject({ before: { status: 'PENDING' }, after: expect.objectContaining({ status: 'REJECTED', kind: 'claim' }) })
    })

    it('rejects a draft by setting the business verification to REJECTED with a version bump', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(draftRow())
      await controller.reject(req, 'c1', { reason: 'Not a real shop' })
      expect(prisma.business.updateMany).toHaveBeenCalledWith({
        where: { id: 'b1', status: 'DRAFT' },
        data: { verification: 'REJECTED', version: { increment: 1 } },
      })
      expect(actions()).toEqual(['business.draft_rejected', 'claim.rejected'])
    })

    it('validates duplicateOfPlaceId (422 when unknown) and records it when known', async () => {
      prisma.claimRequest.findUnique.mockResolvedValue(draftRow())
      prisma.place.findUnique.mockResolvedValueOnce(null)
      await expect(
        controller.reject(req, 'c1', { reason: 'Duplicate', duplicateOfPlaceId: 'nope' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException)
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()

      prisma.place.findUnique.mockResolvedValueOnce({ id: 'p7', name: 'Pizza King' })
      await controller.reject(req, 'c1', { reason: 'Duplicate', duplicateOfPlaceId: 'p7' })
      const data = prisma.claimRequest.updateMany.mock.calls[0][0].data
      expect(data.reason).toContain('Duplicate')
      expect(data.reason).toContain('Pizza King (p7)')
      expect(audits().find((a) => a.action === 'claim.rejected').after).toMatchObject({ duplicateOfPlaceId: 'p7' })
    })

    it.each(['APPROVED', 'REJECTED', 'WITHDRAWN'])('refuses a %s claim with 409', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status }))
      await expect(controller.reject(req, 'c1', { reason: 'x' })).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.claimRequest.updateMany).not.toHaveBeenCalled()
    })

    it.each(['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'])('may reject from %s', async (status) => {
      prisma.claimRequest.findUnique.mockResolvedValue(claimRow({ status }))
      await controller.reject(req, 'c1', { reason: 'x' })
      expect(prisma.claimRequest.updateMany).toHaveBeenCalled()
    })

    it('409s when a concurrent decision wins', async () => {
      prisma.claimRequest.updateMany.mockResolvedValue({ count: 0 })
      await expect(controller.reject(req, 'c1', { reason: 'x' })).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })
  })

  describe('request bodies', () => {
    const errors = async (cls: new () => object, body: object) => (await validate(plainToInstance(cls, body))).length

    it('validates and trims', async () => {
      expect(await errors(MoreInfoDto, { text: '  ask  ' })).toBe(0)
      expect(plainToInstance(MoreInfoDto, { text: '  ask  ' }).text).toBe('ask')
      expect(await errors(MoreInfoDto, { text: '   ' })).toBeGreaterThan(0)
      expect(await errors(MoreInfoDto, { text: 'x'.repeat(501) })).toBeGreaterThan(0)
      expect(await errors(PhoneCheckDto, { result: 'NOT_DONE' })).toBeGreaterThan(0)
      expect(await errors(PhoneCheckDto, { result: 'CONFIRMED', note: 'x'.repeat(501) })).toBeGreaterThan(0)
      expect(await errors(PhoneCheckDto, { result: 'NO_ANSWER' })).toBe(0)
      expect(await errors(ApproveClaimDto, {})).toBe(0)
      expect(await errors(ApproveClaimDto, { note: 'x'.repeat(501) })).toBeGreaterThan(0)
      expect(await errors(RejectClaimDto, {})).toBeGreaterThan(0)
      expect(await errors(RejectClaimDto, { reason: 'dup', duplicateOfPlaceId: 'p1' })).toBe(0)
      expect(await errors(ReviewListQueryDto, { kind: 'other' })).toBeGreaterThan(0)
      expect(await errors(ReviewListQueryDto, { status: 'BOGUS' })).toBeGreaterThan(0)
      expect(await errors(ReviewListQueryDto, { kind: 'draft', status: 'PENDING', limit: '20' })).toBe(0)
    })
  })

  describe('access', () => {
    const routes: [keyof PlatformClaimsController][] = [
      ['list'], ['counts'], ['get'], ['evidence'], ['startReview'], ['moreInfo'], ['phoneCheck'], ['approve'], ['reject'],
    ]

    it.each(routes)('%s needs claims.review behind JwtAuthGuard and PermissionGuard', (name) => {
      expect(Reflect.getMetadata(PERMISSION_KEY, PlatformClaimsController.prototype[name])).toBe('claims.review')
      expect(Reflect.getMetadata(GUARDS_METADATA, PlatformClaimsController)).toEqual([JwtAuthGuard, PermissionGuard])
    })

    it('is not behind ONLINE_CLAIMS', () => {
      expect(Reflect.getMetadata(GUARDS_METADATA, PlatformClaimsController)).not.toContain(OnlineClaimsGuard)
    })

    it('only an ADMIN token from the admin app holds claims.review', () => {
      expect(roleHas('ADMIN' as never, 'claims.review')).toBe(true)
      for (const role of ['DATA_ENTRY', 'PLACE_OWNER', 'USER']) expect(roleHas(role as never, 'claims.review')).toBe(false)
      expect(ADMIN_AUDIENCE_ONLY.has('claims.review')).toBe(true)
      expect(roleHas('ADMIN' as never, 'business.review')).toBe(true)
      expect(ADMIN_AUDIENCE_ONLY.has('business.review')).toBe(true)
    })
  })
})
