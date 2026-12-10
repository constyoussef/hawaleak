import { Injectable, NotFoundException } from '@nestjs/common';
import { BusinessRole, MembershipStatus } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { allows, type BusinessPermission } from './business-permissions';

/** The caller's membership, once access is granted. */
export interface GrantedMembership {
  id: string;
  businessId: string;
  userId: string;
  role: BusinessRole;
  version: number;
  placeIds: string[];
}

/**
 * Answers "may this user do this in this business (on this branch)?" (P1.4).
 * A refusal is always a 404, so non-members can't tell which ids exist.
 */
@Injectable()
export class BusinessAccess {
  constructor(private readonly prisma: PrismaService) {}

  private async membership(userId: string, businessId: string): Promise<GrantedMembership & { status: MembershipStatus } | null> {
    const m = await this.prisma.businessMembership.findUnique({
      where: { businessId_userId: { businessId, userId } },
      select: {
        id: true,
        businessId: true,
        userId: true,
        role: true,
        status: true,
        version: true,
        branches: { select: { placeId: true } },
      },
    });
    if (!m) return null;
    const { branches, ...rest } = m;
    return { ...rest, placeIds: branches.map((b) => b.placeId) };
  }

  /** The membership if it allows `permission` (on `placeId`, when given); else 404 for the business. */
  async require(
    userId: string,
    businessId: string,
    permission: BusinessPermission,
    placeId?: string,
  ): Promise<GrantedMembership> {
    const m = await this.membership(userId, businessId);
    if (!m || !allows(m, permission, placeId)) throw new NotFoundException(`Business ${businessId} not found`);
    const { status: _status, ...granted } = m;
    return granted;
  }

  /** As `require`, for one place (branch): 404 for the place when refused. */
  async requirePlace(userId: string, placeId: string, permission: BusinessPermission): Promise<GrantedMembership> {
    const notFound = () => new NotFoundException(`Place ${placeId} not found`);
    const place = await this.prisma.place.findUnique({ where: { id: placeId }, select: { businessId: true } });
    if (!place?.businessId) throw notFound();
    const m = await this.membership(userId, place.businessId);
    if (!m || !allows(m, permission, placeId)) throw notFound();
    const { status: _status, ...granted } = m;
    return granted;
  }

  /**
   * A Prisma `Place` filter for every place the user may act on with
   * `permission`, or null when there is none.
   */
  async placeFilter(userId: string, permission: BusinessPermission) {
    const rows = await this.prisma.businessMembership.findMany({
      where: { userId, status: MembershipStatus.ACTIVE },
      select: { businessId: true, role: true, status: true, branches: { select: { placeId: true } } },
    });
    const or: { businessId: string; id?: { in: string[] } }[] = [];
    for (const r of rows) {
      const placeIds = r.branches.map((b) => b.placeId);
      if (!allows({ ...r, placeIds }, permission)) continue;
      or.push(placeIds.length ? { businessId: r.businessId, id: { in: placeIds } } : { businessId: r.businessId });
    }
    return or.length ? { OR: or } : null;
  }
}
