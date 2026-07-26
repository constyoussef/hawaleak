import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { CreatePlaceDto } from './dto/create-place.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';
import { PlaceType, EntryStatus } from '@prisma/client';

@Injectable()
export class PlacesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    page = 1,
    pageSize = 20,
    type?: string,
    status?: string,
    search?: string,
  ) {
    const skip = (page - 1) * pageSize;

    const where: any = {};
    if (type && type in PlaceType) {
      where.type = type as PlaceType;
    }
    if (status && status in EntryStatus) {
      where.entryStatus = status as EntryStatus;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { nameAr: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.place.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOne(id: string) {
    const place = await this.prisma.place.findUnique({ where: { id } });
    if (!place) throw new NotFoundException(`Place ${id} not found`);
    return place;
  }

  async create(dto: CreatePlaceDto) {
    return this.prisma.place.create({
      data: dto as any,
    });
  }

  async update(id: string, dto: UpdatePlaceDto) {
    await this.findOne(id); // throws if not found
    return this.prisma.place.update({
      where: { id },
      data: dto as any,
    });
  }

  async remove(id: string) {
    await this.findOne(id); // throws if not found
    return this.prisma.place.delete({ where: { id } });
  }

  async getStats() {
    const [total, complete, inProgress, needsReview] = await Promise.all([
      this.prisma.place.count(),
      this.prisma.place.count({ where: { entryStatus: 'COMPLETE' } }),
      this.prisma.place.count({ where: { entryStatus: 'IN_PROGRESS' } }),
      this.prisma.place.count({ where: { entryStatus: 'NEEDS_REVIEW' } }),
    ]);

    return { total, complete, inProgress, needsReview };
  }
}
