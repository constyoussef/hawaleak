import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  BranchStatus,
  BusinessRole,
  BusinessStatus,
  ClaimStatus,
  MembershipStatus,
  Prisma,
  VerificationStatus,
} from '@prisma/client'
import type {
  BusinessDetail,
  BusinessMember,
  InviteResponse,
  MyBusiness,
  MyBusinessRegistration,
} from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import {
  formatClaimCode,
  generateClaimCode,
  hashClaimCode,
} from '../claims/claim-code'
import { maskPhone } from '../claims/phone-mask'
import { BusinessAccess } from './business-access.service'
import { BRANCH_LIMITED_ROLES } from './business-permissions'
import {
  BranchStatusDto,
  BusinessVersionDto,
  CreateInviteDto,
  OptionalReasonDto,
  UpdateBusinessDto,
  UpdateMemberDto,
} from './dto/business.dto'
import {
  changeBranchStatus,
  resolveReopensAt,
  transitionBusiness,
} from './lifecycle'
import {
  type Actor,
  audit,
  lockBusiness,
  removeMembership,
  snapshot,
} from './memberships'

/** Invites are valid for 7 days. */
export const INVITE_TTL_MS = 7 * 86_400_000

const branchSelect = {
  id: true,
  name: true,
  nameAr: true,
  branchStatus: true,
  reopensAt: true,
} as const
const branchOrder = { createdAt: 'asc' } as const

const branchOut = (p: {
  id: string
  name: string
  nameAr: string | null
  branchStatus: BranchStatus
  reopensAt: Date | null
}) => ({ ...p, reopensAt: p.reopensAt?.toISOString() ?? null })

const business = (userId: string): Actor => ({ id: userId, domain: 'business' })

/**
 * Where a DRAFT business stands in review, from its verification and its
 * newest claim; null for a business that is no longer a draft. Not yet
 * sent is `UNVERIFIED` (also after a withdrawn claim); sent is `PENDING`,
 * and an officer's request for more is the claim's `MORE_INFO_REQUIRED`.
 */
export function registrationOf(
  status: BusinessStatus,
  verification: VerificationStatus,
  claim?: { id: string; status: ClaimStatus; infoRequest: string | null; reason: string | null },
): MyBusinessRegistration | null {
  if (status !== BusinessStatus.DRAFT) return null
  const claimId = claim?.id ?? null
  switch (verification) {
    case VerificationStatus.PENDING:
      return claim?.status === ClaimStatus.MORE_INFO_REQUIRED
        ? { state: 'MORE_INFO_REQUIRED', claimId, infoRequest: claim.infoRequest, reason: null }
        : { state: 'UNDER_REVIEW', claimId, infoRequest: null, reason: null }
    case VerificationStatus.REJECTED:
      return { state: 'REJECTED', claimId, infoRequest: null, reason: claim?.reason ?? null }
    case VerificationStatus.UNVERIFIED:
      return { state: 'DRAFT', claimId: null, infoRequest: null, reason: null }
    default:
      return null
  }
}

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccess,
  ) {}

  /**
   * GET /me/businesses: every active membership, oldest first. Draft
   * businesses are listed too, each with its review state (`registration`),
   * so the Business app can show "under review" next to live shops.
   */
  async mine(userId: string): Promise<{ items: MyBusiness[] }> {
    const rows = await this.prisma.businessMembership.findMany({
      where: { userId, status: MembershipStatus.ACTIVE },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        role: true,
        version: true,
        branches: { select: { placeId: true } },
        business: {
          select: {
            id: true,
            name: true,
            nameAr: true,
            status: true,
            verification: true,
            hiddenAt: true,
            hiddenBy: true,
            version: true,
            primaryCategory: { select: { slug: true } },
            places: { select: branchSelect, orderBy: branchOrder },
          },
        },
      },
    })
    const draftIds = rows.filter((r) => r.business.status === BusinessStatus.DRAFT).map((r) => r.business.id)
    // Newest first, so the first claim seen for a business is its current one.
    const claims = draftIds.length
      ? await this.prisma.claimRequest.findMany({
          where: { businessId: { in: draftIds }, claimantId: userId },
          orderBy: { createdAt: 'desc' },
          select: { id: true, businessId: true, status: true, infoRequest: true, reason: true },
        })
      : []
    const latest = new Map<string, (typeof claims)[number]>()
    for (const c of claims) if (!latest.has(c.businessId)) latest.set(c.businessId, c)
    return {
      items: rows.map((r) => ({
        membershipId: r.id,
        role: r.role,
        version: r.version,
        placeIds: r.branches.map((b) => b.placeId),
        business: {
          id: r.business.id,
          name: r.business.name,
          nameAr: r.business.nameAr,
          status: r.business.status,
          verification: r.business.verification,
          hiddenAt: r.business.hiddenAt?.toISOString() ?? null,
          hiddenBy: r.business.hiddenBy,
          // Not `version`: that one is the membership's.
          businessVersion: r.business.version,
          categorySlug: r.business.primaryCategory.slug,
          branches: r.business.places.map(branchOut),
          registration: registrationOf(r.business.status, r.business.verification, latest.get(r.business.id)),
        },
      })),
    }
  }

  async get(
    businessId: string,
    userId: string,
  ): Promise<{ data: BusinessDetail }> {
    const m = await this.access.require(userId, businessId, 'business.view')
    return { data: await this.detail(businessId, m) }
  }

  private async detail(
    businessId: string,
    m: { id: string; role: BusinessRole; placeIds: string[]; version: number },
  ) {
    const b = await this.prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        nameAr: true,
        status: true,
        verification: true,
        hiddenAt: true,
        hiddenBy: true,
        version: true,
        primaryCategoryId: true,
        places: { select: branchSelect, orderBy: branchOrder },
      },
    })
    const { places, version, hiddenAt, ...rest } = b
    return {
      ...rest,
      hiddenAt: hiddenAt?.toISOString() ?? null,
      businessVersion: version,
      branches: places.map(branchOut),
      membership: {
        id: m.id,
        role: m.role,
        placeIds: m.placeIds,
        version: m.version,
      },
    }
  }

  /** PATCH /businesses/:id: the business profile (name, nameAr). */
  async update(
    businessId: string,
    userId: string,
    dto: UpdateBusinessDto,
  ): Promise<{ data: BusinessDetail }> {
    const m = await this.access.require(userId, businessId, 'business.edit')
    const data: Prisma.BusinessUpdateInput = {}
    if (dto.name !== undefined) data.name = dto.name
    if (dto.nameAr !== undefined) data.nameAr = dto.nameAr
    if (Object.keys(data).length) {
      await this.prisma.$transaction(async (tx) => {
        const before = await tx.business.findUniqueOrThrow({
          where: { id: businessId },
          select: { name: true, nameAr: true, status: true },
        })
        const { status, ...old } = before
        await tx.business.update({ where: { id: businessId }, data })
        // A draft is reviewed and duplicate-searched through its branch, so
        // while it is a draft with a single branch the branch keeps the name.
        if (status === BusinessStatus.DRAFT) {
          const branches = await tx.place.findMany({
            where: { businessId },
            select: { id: true },
            take: 2,
          })
          if (branches.length === 1)
            await tx.place.update({
              where: { id: branches[0].id },
              data: {
                ...(dto.name !== undefined ? { name: dto.name } : {}),
                ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
              },
            })
        }
        await audit(
          tx,
          business(userId),
          'business.updated',
          { type: 'Business', id: businessId },
          {
            before: old,
            after: { ...old, ...data },
          },
        )
      })
    }
    return { data: await this.detail(businessId, m) }
  }

  /** POST /businesses/:id/hide */
  hide(businessId: string, userId: string, dto: BusinessVersionDto) {
    return this.change(businessId, userId, 'business.hide', dto.version, {
      kind: 'hide',
    })
  }

  /** POST /businesses/:id/unhide */
  unhide(businessId: string, userId: string, dto: BusinessVersionDto) {
    return this.change(businessId, userId, 'business.hide', dto.version, {
      kind: 'unhide',
    })
  }

  /** POST /businesses/:id/archive: ACTIVE or DRAFT only (the table says so). */
  archive(businessId: string, userId: string, dto: OptionalReasonDto) {
    return this.change(
      businessId,
      userId,
      'business.archive',
      dto.version,
      { kind: 'status', to: 'ARCHIVED' },
      dto.reason,
    )
  }

  private async change(
    businessId: string,
    userId: string,
    permission: 'business.hide' | 'business.archive',
    version: number,
    change: Parameters<typeof transitionBusiness>[1]['change'],
    reason?: string,
  ): Promise<{ data: BusinessDetail }> {
    const m = await this.access.require(userId, businessId, permission)
    await this.prisma.$transaction((tx) =>
      transitionBusiness(tx, {
        businessId,
        version,
        change,
        actor: business(userId),
        reason,
      }),
    )
    return { data: await this.detail(businessId, m) }
  }

  /** PATCH /businesses/:id/branches/:placeId/status */
  async setBranchStatus(
    businessId: string,
    placeId: string,
    userId: string,
    dto: BranchStatusDto,
  ): Promise<{ data: BusinessDetail }> {
    const m = await this.access.require(
      userId,
      businessId,
      'branch.edit',
      placeId,
    )
    const reopensAt = resolveReopensAt(dto.status, dto.reopensAt)
    await this.prisma.$transaction((tx) =>
      changeBranchStatus(tx, {
        businessId,
        placeId,
        to: dto.status,
        reopensAt,
        actor: business(userId),
      }),
    )
    return { data: await this.detail(businessId, m) }
  }

  /** GET /businesses/:id/members: active members, oldest first. */
  async members(
    businessId: string,
    userId: string,
  ): Promise<{ items: BusinessMember[] }> {
    await this.access.require(userId, businessId, 'members.manage')
    const rows = await this.prisma.businessMembership.findMany({
      where: { businessId, status: MembershipStatus.ACTIVE },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        version: true,
        source: true,
        createdAt: true,
        branches: { select: { placeId: true } },
        user: { select: { phone: true } },
      },
    })
    return {
      items: rows.map((r) => {
        const isMe = r.userId === userId
        return {
          id: r.id,
          userId: r.userId,
          role: r.role,
          status: r.status,
          version: r.version,
          source: r.source,
          placeIds: r.branches.map((b) => b.placeId),
          phone: isMe ? (r.user.phone ?? '') : maskPhone(r.user.phone),
          isMe,
          joinedAt: r.createdAt.toISOString(),
        }
      }),
    }
  }

  /** An active member of this business (other than by status), or 404. */
  private async target(
    tx: Prisma.TransactionClient,
    businessId: string,
    membershipId: string,
  ) {
    const t = await tx.businessMembership.findFirst({
      where: { id: membershipId, businessId, status: MembershipStatus.ACTIVE },
      select: {
        id: true,
        businessId: true,
        userId: true,
        role: true,
        version: true,
        source: true,
        status: true,
        branches: { select: { placeId: true } },
      },
    })
    if (!t) throw new NotFoundException('Member not found')
    return { ...t, placeIds: t.branches.map((b) => b.placeId) }
  }

  /**
   * Branch limits: only for roles that can have them, without duplicates,
   * and only this business's places.
   */
  private async checkBranches(
    tx: Prisma.TransactionClient,
    businessId: string,
    role: BusinessRole,
    placeIds: string[],
  ) {
    if (!placeIds.length) return []
    if (!BRANCH_LIMITED_ROLES.has(role)) {
      throw new BadRequestException(
        `A ${role} covers every branch; send no placeIds`,
      )
    }
    const unique = [...new Set(placeIds)]
    const found = await tx.place.count({
      where: { id: { in: unique }, businessId },
    })
    if (found !== unique.length)
      throw new BadRequestException(
        'Every branch must be a place of this business',
      )
    return unique
  }

  /**
   * PATCH /businesses/:id/members/:membershipId: role and branches, with the
   * version the caller last read. Never to or from Owner (that is the
   * ownership transfer workflow).
   */
  async updateMember(
    businessId: string,
    membershipId: string,
    userId: string,
    dto: UpdateMemberDto,
  ) {
    await this.access.require(userId, businessId, 'roles.change')
    await this.prisma.$transaction(async (tx) => {
      await lockBusiness(tx, businessId)
      const t = await this.target(tx, businessId, membershipId)
      if (t.role === BusinessRole.OWNER)
        throw new BadRequestException(
          "The Owner's role can only change through an ownership transfer",
        )
      if (t.version !== dto.version)
        throw new ConflictException(
          'This member was changed by someone else; reload',
        )
      const role = dto.role ?? t.role
      // A role without branch limits drops any it had; otherwise keep them unless new ones are sent.
      const requested =
        dto.placeIds ?? (BRANCH_LIMITED_ROLES.has(role) ? t.placeIds : [])
      const placeIds = await this.checkBranches(tx, businessId, role, requested)
      const updated = await tx.businessMembership.updateMany({
        where: {
          id: t.id,
          version: dto.version,
          status: MembershipStatus.ACTIVE,
        },
        data: { role, version: { increment: 1 } },
      })
      if (updated.count !== 1)
        throw new ConflictException(
          'This member was changed by someone else; reload',
        )
      await tx.membershipBranch.deleteMany({ where: { membershipId: t.id } })
      if (placeIds.length) {
        await tx.membershipBranch.createMany({
          data: placeIds.map((placeId) => ({ membershipId: t.id, placeId })),
        })
      }
      await audit(
        tx,
        business(userId),
        'membership.role_changed',
        { type: 'BusinessMembership', id: t.id },
        {
          before: snapshot(t),
          after: snapshot({ ...t, role, placeIds }),
        },
      )
    })
    return this.members(businessId, userId)
  }

  /**
   * DELETE /businesses/:id/members/:membershipId. Owners and Admins remove
   * anyone but the Owner; any member may leave, except the Owner (who must
   * transfer ownership first, so a business never loses its last Owner here).
   */
  async removeMember(
    businessId: string,
    membershipId: string,
    userId: string,
  ): Promise<void> {
    const me = await this.access.require(userId, businessId, 'business.view')
    await this.prisma.$transaction(async (tx) => {
      await lockBusiness(tx, businessId)
      const t = await this.target(tx, businessId, membershipId)
      if (t.id !== me.id)
        await this.access.require(userId, businessId, 'members.manage')
      if (t.role === BusinessRole.OWNER) {
        throw new ConflictException(
          'The Owner cannot be removed; transfer ownership first',
        )
      }
      await removeMembership(tx, t, business(userId), {
        reason:
          t.id === me.id ? 'Left the business' : 'Removed by a business admin',
        promote: false,
      })
    })
  }

  /** POST /businesses/:id/invites: a one-time code for a new member, shown once. */
  async createInvite(
    businessId: string,
    userId: string,
    dto: CreateInviteDto,
  ): Promise<InviteResponse> {
    await this.access.require(userId, businessId, 'members.manage')
    const code = generateClaimCode()
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS)
    const placeIds = await this.prisma.$transaction(async (tx) => {
      const ids = await this.checkBranches(
        tx,
        businessId,
        dto.role,
        dto.placeIds ?? [],
      )
      const invite = await tx.businessInvite.create({
        data: {
          codeHash: hashClaimCode(code),
          businessId,
          role: dto.role,
          placeIds: ids,
          createdById: userId,
          expiresAt,
        },
        select: { id: true },
      })
      await audit(
        tx,
        business(userId),
        'invite.created',
        { type: 'BusinessInvite', id: invite.id },
        {
          after: {
            businessId,
            role: dto.role,
            placeIds: ids,
            expiresAt: expiresAt.toISOString(),
          },
        },
      )
      return ids
    })
    return {
      data: {
        code: formatClaimCode(code),
        expiresAt: expiresAt.toISOString(),
        role: dto.role,
        placeIds,
      },
    }
  }
}
