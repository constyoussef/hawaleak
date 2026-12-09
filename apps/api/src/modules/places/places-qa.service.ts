import { Injectable } from '@nestjs/common'
import { PlaceSource, Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { QaQueryDto } from './dto/public-query.dto'
import { hoursInclude, withOpenStatus } from './place-response'

/** Staff data-quality views: what's missing or old. */
@Injectable()
export class PlacesQaService {
  constructor(private readonly prisma: PrismaService) {}

  /** Data-quality filters. DEMO places are never part of QA. */
  private where(issue?: QaQueryDto['issue']): Prisma.PlaceWhereInput {
    const base: Prisma.PlaceWhereInput = { source: { not: PlaceSource.DEMO } }
    switch (issue) {
      case 'missingHours':
        return { ...base, hours: { none: {} } }
      case 'missingPhone':
        return { ...base, OR: [{ phone: null }, { phone: '' }] }
      case 'unverified':
        return { ...base, verifiedAt: null }
      case 'stale':
        return {
          ...base,
          updatedAt: { lt: new Date(Date.now() - 30 * 86_400_000) },
        }
      default:
        return base
    }
  }

  async getSummary() {
    const [missingHours, missingPhone, unverified, stale, total] =
      await Promise.all([
        this.prisma.place.count({ where: this.where('missingHours') }),
        this.prisma.place.count({ where: this.where('missingPhone') }),
        this.prisma.place.count({ where: this.where('unverified') }),
        this.prisma.place.count({ where: this.where('stale') }),
        this.prisma.place.count({ where: this.where() }),
      ])
    return { missingHours, missingPhone, unverified, stale, total }
  }

  async getList(q: QaQueryDto) {
    const where = this.where(q.issue)
    const [items, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        orderBy: { updatedAt: 'asc' },
        include: hoursInclude(),
      }),
      this.prisma.place.count({ where }),
    ])
    return {
      items: items.map(withOpenStatus),
      total,
      page: q.page,
      pageSize: q.pageSize,
    }
  }
}
