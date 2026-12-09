import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../prisma.service'

/** Like and save counters (public until mobile auth exists). */
@Injectable()
export class PlacesEngagementService {
  constructor(private readonly prisma: PrismaService) {}

  /** Like (`on`) or un-like a place. Counts never drop below zero. */
  setLiked(id: string, on: boolean) {
    return this.bumpCounter(id, 'likeCount', on)
  }

  /** Save (`on`) or un-save a place. Counts never drop below zero. */
  setSaved(id: string, on: boolean) {
    return this.bumpCounter(id, 'saveCount', on)
  }

  private async bumpCounter(
    id: string,
    field: 'likeCount' | 'saveCount',
    on: boolean,
  ) {
    // Existence check only (404 for unknown ids) — no need to load hours here.
    const exists = await this.prisma.place.findUnique({
      where: { id },
      select: { id: true },
    })
    if (!exists) throw new NotFoundException(`Place ${id} not found`)
    if (on) {
      await this.prisma.place.update({
        where: { id },
        data: { [field]: { increment: 1 } },
      })
    } else {
      // Conditional decrement keeps the floor at 0 without a read-modify-write race.
      await this.prisma.place.updateMany({
        where: { id, [field]: { gt: 0 } },
        data: { [field]: { decrement: 1 } },
      })
    }
    const counts = await this.prisma.place.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true, saveCount: true },
    })
    return { id, on, count: counts[field] }
  }
}
