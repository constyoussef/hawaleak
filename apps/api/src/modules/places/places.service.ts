import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { CreatePlaceDto } from './dto/create-place.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';
import { EntryStatus, PlaceSource, PlaceType, Prisma } from '@prisma/client';
import type { JwtPayload } from '../auth/jwt-payload';
import { HoursExceptionDto, SetHoursDto } from './dto/hours.dto';
import { HoursExceptionRow, HoursRow, openStatus } from './hours';
import { NearbyQueryDto, ReelsQueryDto, TrendingQueryDto } from './dto/public-query.dto';

@Injectable()
export class PlacesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    page = 1,
    pageSize = 20,
    type?: string,
    status?: string,
    search?: string,
    staff = false,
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
        omit: staff ? undefined : PUBLIC_OMIT,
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

  async findOne(id: string, staff = true) {
    const place = await this.prisma.place.findUnique({
      where: { id },
      omit: staff ? undefined : PUBLIC_OMIT,
      include: hoursInclude(),
    });
    if (!place) throw new NotFoundException(`Place ${id} not found`);
    return withOpenStatus(place);
  }

  /**
   * Create a place. With `fieldCollected` from a staff caller, the
   * collection metadata comes from the token — the body can't set it.
   */
  async create(dto: CreatePlaceDto, actor?: JwtPayload) {
    const { hours, fieldCollected, ...fields } = dto;
    const collection =
      fieldCollected && actor
        ? { source: PlaceSource.FIELD, collectedAt: new Date(), collectedById: actor.sub }
        : {};
    const place = await this.prisma.place.create({
      data: {
        ...(fields as Prisma.PlaceUncheckedCreateInput),
        ...collection,
        ...(hours && {
          hours: { create: hours.weekly },
          hoursExceptions: { create: (hours.exceptions ?? []).map(toExceptionData) },
        }),
      },
      include: hoursInclude(),
    });
    return withOpenStatus(place);
  }

  async update(id: string, dto: UpdatePlaceDto) {
    await this.findOne(id); // throws if not found
    const { hours, fieldCollected: _ignored, ...fields } = dto;
    await this.prisma.place.update({
      where: { id },
      data: fields as Prisma.PlaceUncheckedUpdateInput,
    });
    return hours ? this.setHours(id, hours) : this.findOne(id);
  }

  /** Replace a place's whole schedule (weekly rows and exceptions). */
  async setHours(id: string, dto: SetHoursDto) {
    await this.findOne(id);
    await this.prisma.$transaction([
      this.prisma.placeHours.deleteMany({ where: { placeId: id } }),
      this.prisma.placeHoursException.deleteMany({ where: { placeId: id } }),
      this.prisma.placeHours.createMany({ data: dto.weekly.map((r) => ({ ...r, placeId: id })) }),
      this.prisma.placeHoursException.createMany({
        data: (dto.exceptions ?? []).map((e) => ({ ...toExceptionData(e), placeId: id })),
      }),
    ]);
    return this.findOne(id);
  }

  /** Places this staff member collected recently (field tool "my entries"). */
  async findMine(userId: string, since?: Date) {
    const items = await this.prisma.place.findMany({
      where: {
        collectedById: userId,
        createdAt: { gte: since ?? new Date(Date.now() - 7 * 86_400_000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: hoursInclude(),
    });
    return { items: items.map(withOpenStatus) };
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

  /** Places within `radiusKm` of a point, nearest first, with `distanceKm`. */
  async findNearby(q: NearbyQueryDto) {
    const rows = await this.prisma.$queryRaw<{ id: string; distanceKm: number }[]>(Prisma.sql`
      SELECT id, "distanceKm" FROM (
        SELECT id, (${EARTH_RADIUS_KM} * acos(least(1,
          cos(radians(${q.lat})) * cos(radians(lat)) * cos(radians(lng) - radians(${q.lng}))
          + sin(radians(${q.lat})) * sin(radians(lat))
        ))) AS "distanceKm"
        FROM "Place"
        ${q.type ? Prisma.sql`WHERE type = ${q.type}::"PlaceType"` : Prisma.empty}
      ) AS d
      WHERE "distanceKm" <= ${q.radiusKm}
      ORDER BY "distanceKm" ASC
      LIMIT ${q.limit}
    `);
    if (rows.length === 0) return { items: [] };

    const places = await this.prisma.place.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      omit: PUBLIC_OMIT,
      include: hoursInclude(),
    });
    const byId = new Map(places.map((p) => [p.id, p]));
    const items = rows.flatMap((r) => {
      const place = byId.get(r.id);
      return place ? [{ ...withOpenStatus(place), distanceKm: round1(r.distanceKm) }] : [];
    });
    return { items };
  }

  /** Most saved/liked places, best rated first among equals. */
  async findTrending(q: TrendingQueryDto) {
    const items = await this.prisma.place.findMany({
      where: q.type ? { type: q.type } : undefined,
      orderBy: [{ saveCount: 'desc' }, { likeCount: 'desc' }, { rating: 'desc' }],
      take: q.limit,
      omit: PUBLIC_OMIT,
      include: hoursInclude(),
    });
    return { items: items.map(withOpenStatus) };
  }

  /** Reels feed: only places that have a video, newest first. */
  async getReelsFeed(q: ReelsQueryDto) {
    const where: Prisma.PlaceWhereInput = {
      videoUrl: { not: null },
      ...(q.type && { type: q.type }),
    };
    const skip = (q.page - 1) * q.pageSize;
    const [places, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip,
        take: q.pageSize,
        orderBy: { createdAt: 'desc' },
        omit: PUBLIC_OMIT,
        include: hoursInclude(),
      }),
      this.prisma.place.count({ where }),
    ]);
    const hasPoint = q.lat !== undefined && q.lng !== undefined;
    const items = places.map((p) => {
      const place = withOpenStatus(p);
      return hasPoint ? { ...place, distanceKm: round1(haversineKm(q.lat!, q.lng!, p.lat, p.lng)) } : place;
    });
    return { items, page: q.page, pageSize: q.pageSize, hasMore: skip + places.length < total };
  }

  /** Like (`on`) or un-like a place. Counts never drop below zero. */
  setLiked(id: string, on: boolean) {
    return this.bumpCounter(id, 'likeCount', on);
  }

  /** Save (`on`) or un-save a place. Counts never drop below zero. */
  setSaved(id: string, on: boolean) {
    return this.bumpCounter(id, 'saveCount', on);
  }

  private async bumpCounter(id: string, field: 'likeCount' | 'saveCount', on: boolean) {
    // Existence check only (404 for unknown ids) — no need to load hours here.
    const exists = await this.prisma.place.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException(`Place ${id} not found`);
    if (on) {
      await this.prisma.place.update({ where: { id }, data: { [field]: { increment: 1 } } });
    } else {
      // Conditional decrement keeps the floor at 0 without a read-modify-write race.
      await this.prisma.place.updateMany({
        where: { id, [field]: { gt: 0 } },
        data: { [field]: { decrement: 1 } },
      });
    }
    const counts = await this.prisma.place.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true, saveCount: true },
    });
    return { id, on, count: counts[field] };
  }
}

const EARTH_RADIUS_KM = 6371;

/** Internal columns never sent to anonymous clients. */
export const PUBLIC_OMIT = {
  notes: true,
  wifiSsid: true,
  entryStatus: true,
  ownerId: true,
  collectedById: true,
  source: true,
} as const;

/** Weekly hours + exceptions that still matter (ended yesterday or later). */
export const hoursInclude = () =>
  ({
    hours: { orderBy: [{ weekday: 'asc' as const }, { opensMin: 'asc' as const }] },
    hoursExceptions: {
      where: { endsOn: { gte: new Date(Date.now() - 86_400_000) } },
      orderBy: { startsOn: 'asc' as const },
    },
  }) satisfies Prisma.PlaceInclude;

/** Attach the computed open status (null when no structured hours). */
export function withOpenStatus<T extends { hours: HoursRow[]; hoursExceptions: HoursExceptionRow[] }>(place: T) {
  return { ...place, openStatus: openStatus(place.hours, place.hoursExceptions) };
}

const toExceptionData = (e: HoursExceptionDto) => ({
  startsOn: new Date(e.startsOn),
  endsOn: new Date(e.endsOn),
  closed: e.closed,
  opensMin: e.closed ? null : (e.opensMin ?? null),
  closesMin: e.closed ? null : (e.closesMin ?? null),
  label: e.label ?? null,
});

const round1 = (n: number) => Math.round(n * 10) / 10;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
