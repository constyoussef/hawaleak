import { Injectable, NotFoundException } from '@nestjs/common'
import { BusinessRole, MembershipStatus } from '@prisma/client'
import type { PlatformBusinessDetail } from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { maskPhone } from '../claims/phone-mask'
import {
  BranchStatusDto,
  BusinessVersionDto,
  OptionalReasonDto,
  RequiredReasonDto,
} from './dto/business.dto'
import {
  type BusinessChange,
  changeBranchStatus,
  resolveReopensAt,
  transitionBusiness,
} from './lifecycle'
import type { Actor } from './memberships'

const platform = (userId: string): Actor => ({ id: userId, domain: 'platform' })

/** Platform moderation of businesses (P2.2): suspend, lift, hide, archive, restore. */
@Injectable()
export class PlatformBusinessesService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /platform/businesses/:id */
  async get(businessId: string): Promise<{ data: PlatformBusinessDetail }> {
    const [b, events, claims] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: {
          id: true,
          name: true,
          nameAr: true,
          status: true,
          verification: true,
          verifiedAt: true,
          hiddenAt: true,
          hiddenBy: true,
          suspendedFrom: true,
          archivedAt: true,
          version: true,
          places: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              name: true,
              nameAr: true,
              branchStatus: true,
              reopensAt: true,
              areaId: true,
            },
          },
          memberships: {
            where: { status: MembershipStatus.ACTIVE },
            select: {
              role: true,
              userId: true,
              user: { select: { phone: true, email: true } },
            },
          },
        },
      }),
      this.prisma.auditEvent.findMany({
        where: { entityType: 'Business', entityId: businessId },
        orderBy: [{ at: 'desc' }, { id: 'desc' }],
        take: 20,
      }),
      this.prisma.claimRequest.findMany({
        where: { businessId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
        select: {
          id: true,
          channel: true,
          status: true,
          placeId: true,
          claimantId: true,
          claimant: { select: { phone: true } },
          createdAt: true,
          decidedAt: true,
          reason: true,
        },
      }),
    ])
    if (!b) throw new NotFoundException(`Business ${businessId} not found`)
    const owner = b.memberships.find((m) => m.role === BusinessRole.OWNER)
    return {
      data: {
        id: b.id,
        name: b.name,
        nameAr: b.nameAr,
        status: b.status,
        verification: b.verification,
        verifiedAt: b.verifiedAt?.toISOString() ?? null,
        hiddenAt: b.hiddenAt?.toISOString() ?? null,
        hiddenBy: b.hiddenBy,
        suspendedFrom: b.suspendedFrom,
        archivedAt: b.archivedAt?.toISOString() ?? null,
        version: b.version,
        branches: b.places.map((p) => ({
          ...p,
          reopensAt: p.reopensAt?.toISOString() ?? null,
        })),
        owner: owner
          ? {
              userId: owner.userId,
              phoneMasked: maskPhone(owner.user.phone),
              email: owner.user.email,
            }
          : null,
        memberCount: b.memberships.length,
        claims: claims.map((c) => ({
          id: c.id,
          channel: c.channel,
          status: c.status,
          placeId: c.placeId,
          claimant: {
            userId: c.claimantId,
            phoneMasked: maskPhone(c.claimant.phone),
          },
          createdAt: c.createdAt.toISOString(),
          decidedAt: c.decidedAt?.toISOString() ?? null,
          reason: c.reason,
        })),
        audit: events.map((e) => ({
          id: e.id,
          at: e.at.toISOString(),
          actorId: e.actorId,
          actorDomain: e.actorDomain,
          action: e.action,
          reason: e.reason,
          before: e.before,
          after: e.after,
        })),
      },
    }
  }

  suspend(id: string, adminId: string, dto: RequiredReasonDto) {
    return this.change(id, adminId, dto, { kind: 'status', to: 'SUSPENDED' })
  }

  /** Back to the status saved when it was suspended. */
  lift(id: string, adminId: string, dto: OptionalReasonDto) {
    return this.change(id, adminId, dto, { kind: 'status', to: 'ACTIVE' })
  }

  hide(id: string, adminId: string, dto: RequiredReasonDto) {
    return this.change(id, adminId, dto, { kind: 'hide' })
  }

  unhide(id: string, adminId: string, dto: OptionalReasonDto) {
    return this.change(id, adminId, dto, { kind: 'unhide' })
  }

  archive(id: string, adminId: string, dto: RequiredReasonDto) {
    return this.change(id, adminId, dto, { kind: 'status', to: 'ARCHIVED' })
  }

  restore(id: string, adminId: string, dto: OptionalReasonDto) {
    return this.change(id, adminId, dto, { kind: 'status', to: 'ACTIVE' })
  }

  /** PATCH /platform/businesses/:id/branches/:placeId/status */
  async setBranchStatus(
    businessId: string,
    placeId: string,
    adminId: string,
    dto: BranchStatusDto,
  ) {
    await this.exists(businessId)
    const reopensAt = resolveReopensAt(dto.status, dto.reopensAt)
    await this.prisma.$transaction((tx) =>
      changeBranchStatus(tx, {
        businessId,
        placeId,
        to: dto.status,
        reopensAt,
        actor: platform(adminId),
      }),
    )
    return this.get(businessId)
  }

  private async exists(businessId: string) {
    const b = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    })
    if (!b) throw new NotFoundException(`Business ${businessId} not found`)
  }

  private async change(
    businessId: string,
    adminId: string,
    dto: BusinessVersionDto & { reason?: string },
    change: BusinessChange,
  ) {
    await this.exists(businessId)
    await this.prisma.$transaction((tx) =>
      transitionBusiness(tx, {
        businessId,
        version: dto.version,
        change,
        actor: platform(adminId),
        reason: dto.reason,
      }),
    )
    return this.get(businessId)
  }
}
