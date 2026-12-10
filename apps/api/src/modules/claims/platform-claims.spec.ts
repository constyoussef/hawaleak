import 'reflect-metadata'
import { NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { PrismaService } from '../../prisma.service'
import { PERMISSION_KEY } from '../auth/permission.decorator'
import { ADMIN_AUDIENCE_ONLY, roleHas } from '../auth/permissions'
import { EvidenceService } from './evidence.service'
import { PlatformClaimsController } from './platform-claims.controller'
import { PlatformClaimsService } from './platform-claims.service'

describe('GET /platform/claims/:id/evidence (P2.4)', () => {
  const prisma = {
    claimRequest: { findUnique: jest.fn() },
    auditEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  }
  const evidence = { signedViewUrl: jest.fn() }
  let controller: PlatformClaimsController

  beforeEach(async () => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma))
    evidence.signedViewUrl.mockResolvedValue('https://signed.example/get')
    const mod = await Test.createTestingModule({
      controllers: [PlatformClaimsController],
      providers: [
        PlatformClaimsService,
        { provide: PrismaService, useValue: prisma },
        { provide: EvidenceService, useValue: evidence },
      ],
    }).compile()
    controller = mod.get(PlatformClaimsController)
  })

  const req = { user: { sub: 'officer-1' } } as never

  it('returns a signed URL and audits the view with the platform actor', async () => {
    prisma.claimRequest.findUnique.mockResolvedValue({ id: 'c1', photoKey: 'evidence/u/a.jpg', evidenceDeletedAt: null })
    await expect(controller.evidence(req, 'c1')).resolves.toEqual({
      data: { url: 'https://signed.example/get', expiresIn: 300 },
    })
    expect(evidence.signedViewUrl).toHaveBeenCalledWith('evidence/u/a.jpg')
    expect(prisma.auditEvent.create).toHaveBeenCalledTimes(1)
    expect(prisma.auditEvent.create.mock.calls[0][0].data).toMatchObject({
      actorId: 'officer-1',
      actorDomain: 'platform',
      action: 'evidence.viewed',
      entityType: 'ClaimRequest',
      entityId: 'c1',
    })
  })

  it.each([
    ['the claim does not exist', null],
    ['there is no photo key (card claim)', { id: 'c1', photoKey: null, evidenceDeletedAt: null }],
    ['the evidence was deleted', { id: 'c1', photoKey: 'evidence/u/a.jpg', evidenceDeletedAt: new Date() }],
  ])('answers 404 when %s, without signing or auditing', async (_n, row) => {
    prisma.claimRequest.findUnique.mockResolvedValue(row)
    await expect(controller.evidence(req, 'c1')).rejects.toBeInstanceOf(NotFoundException)
    expect(evidence.signedViewUrl).not.toHaveBeenCalled()
    expect(prisma.auditEvent.create).not.toHaveBeenCalled()
  })

  it('audits every call', async () => {
    prisma.claimRequest.findUnique.mockResolvedValue({ id: 'c1', photoKey: 'k', evidenceDeletedAt: null })
    await controller.evidence(req, 'c1')
    await controller.evidence(req, 'c1')
    expect(prisma.auditEvent.create).toHaveBeenCalledTimes(2)
  })

  it('needs claims.review, which only an ADMIN token from the admin app holds', () => {
    expect(Reflect.getMetadata(PERMISSION_KEY, PlatformClaimsController.prototype.evidence)).toBe('claims.review')
    expect(roleHas('ADMIN' as never, 'claims.review')).toBe(true)
    for (const role of ['DATA_ENTRY', 'PLACE_OWNER', 'USER'])
      expect(roleHas(role as never, 'claims.review')).toBe(false)
    expect(ADMIN_AUDIENCE_ONLY.has('claims.review')).toBe(true)
  })
})
