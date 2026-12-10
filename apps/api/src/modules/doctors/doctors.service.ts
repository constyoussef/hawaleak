import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PlaceSource, Prisma } from '@prisma/client';
import type { DoctorListResponse, PublicDoctor } from '@hawaleak/types';
import { PrismaService } from '../../prisma.service';
import { AreaService, PUBLISHED_PLACE } from '../area/area.service';
import type { JwtPayload } from '../auth/jwt-payload';
import { CATEGORY_PUBLIC_SELECT } from '../categories/categories.service';
import { SYSTEM_ACTOR, staffActor, type ChangeActor } from '../changes/change-diff';
import { ChangesService } from '../changes/changes.service';
import { haversineKm } from '../places/geo';
import { CreateDoctorDto, DoctorListQueryDto, PracticeInputDto, UpdateDoctorDto } from './dto/doctor.dto';
import { matchDoctor, practiceStatus, sortDoctors, todaySessions } from './doctor-status';

const AREA_MARGIN_KM = 5;
const CANDIDATE_CAP = 1000;

const PLACE_SELECT = {
  id: true,
  type: true,
  category: { select: CATEGORY_PUBLIC_SELECT },
  name: true,
  nameAr: true,
  lat: true,
  lng: true,
  district: true,
  address: true,
  addressAr: true,
  phone: true,
  whatsapp: true,
} as const;

/** What the change log keeps of a practice (M1.4). */
const PRACTICE_LOG_SELECT = {
  placeId: true,
  fee: true,
  bookingByPhone: true,
  bookingPhone: true,
  hours: { select: { weekday: true, opensMin: true, closesMin: true } },
} as const;

type LoggedPractice = Prisma.DoctorPracticeGetPayload<{ select: typeof PRACTICE_LOG_SELECT }>;

function practiceValue(p: LoggedPractice) {
  const hours = [...p.hours].sort((a, b) => a.weekday - b.weekday || a.opensMin - b.opensMin);
  return { fee: p.fee, bookingByPhone: p.bookingByPhone, bookingPhone: p.bookingPhone, hours };
}

/** One `practice:<doctorId>` change on the clinic, or none when nothing changed. */
function practiceChange(doctorId: string, before: LoggedPractice | null, after: LoggedPractice | null) {
  const oldValue = before && practiceValue(before);
  const newValue = after && practiceValue(after);
  return JSON.stringify(oldValue) === JSON.stringify(newValue)
    ? []
    : [{ field: `practice:${doctorId}`, oldValue, newValue }];
}

/** Internal columns never sent to anonymous clients. */
export const DOCTOR_PUBLIC_OMIT = { notes: true, source: true, collectedById: true, collectedAt: true } as const;

const round1 = (n: number) => Math.round(n * 10) / 10;

type PracticeRow = Prisma.DoctorPracticeGetPayload<{
  include: { place: { select: typeof PLACE_SELECT }; hours: true };
}>;

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly area: AreaService,
    private readonly changes: ChangesService,
  ) {}

  private practiceInclude(where?: Prisma.DoctorPracticeWhereInput) {
    return {
      where,
      orderBy: { createdAt: 'asc' as const },
      include: { place: { select: PLACE_SELECT }, hours: true },
    };
  }

  /** Shape a stored practice: sorted hours, status and today's sessions (Cairo). */
  private toPractice(p: PracticeRow, now: Date, user: { lat: number; lng: number } | null) {
    const hours = p.hours
      .map(({ weekday, opensMin, closesMin }) => ({ weekday, opensMin, closesMin }))
      .sort((a, b) => a.weekday - b.weekday || a.opensMin - b.opensMin);
    return {
      id: p.id,
      place: p.place,
      fee: p.fee,
      bookingByPhone: p.bookingByPhone,
      bookingPhone: p.bookingPhone,
      hours,
      status: practiceStatus(hours, now),
      today: todaySessions(hours, now),
      ...(user && { distanceKm: round1(haversineKm(user.lat, user.lng, p.place.lat, p.place.lng)) }),
    };
  }

  private toDoctor<D extends { practices: PracticeRow[] }>(
    doctor: D,
    now: Date,
    user: { lat: number; lng: number } | null = null,
    practices: PracticeRow[] = doctor.practices,
  ) {
    const shaped = practices.map((p) => this.toPractice(p, now, user));
    return {
      ...doctor,
      practices: shaped,
      seesPatientsToday: shaped.some((p) => p.today.length > 0),
      hoursMissing: shaped.every((p) => p.hours.length === 0),
    };
  }

  /** Doctors with a practice in one area (`?area=` or the default): filtered, ordered, paginated. */
  async list(q: DoctorListQueryDto, staff = false): Promise<DoctorListResponse> {
    if ((q.lat === undefined) !== (q.lng === undefined)) {
      throw new BadRequestException('lat and lng must be sent together');
    }
    // A clinic's doctors are listed in the clinic's own area unless one is named.
    const area =
      q.placeId && !q.area
        ? await this.area.ofPlace(q.placeId, staff)
        : await this.area.forQuery(q.area, staff);
    const now = new Date();
    if (!area) return { items: [], total: 0, page: q.page, pageSize: q.pageSize, hasMore: false, usedLocation: false };
    // Practices count when their place is in the area (M1.3: by areaId, not radius).
    const practiceWhere: Prisma.DoctorPracticeWhereInput = {
      place: { areaId: area.id, ...(!staff && PUBLISHED_PLACE) },
    };
    const rows = await this.prisma.doctor.findMany({
      where: {
        ...(q.specialty && { specialty: q.specialty }),
        practices: { some: q.placeId ? { ...practiceWhere, placeId: q.placeId } : practiceWhere },
      },
      take: CANDIDATE_CAP,
      omit: staff ? undefined : DOCTOR_PUBLIC_OMIT,
      include: { practices: this.practiceInclude(practiceWhere) },
    });

    const usedLocation =
      q.lat !== undefined &&
      q.lng !== undefined &&
      haversineKm(area.lat, area.lng, q.lat, q.lng) <= area.radiusKm + AREA_MARGIN_KM;
    const user = usedLocation ? { lat: q.lat!, lng: q.lng! } : null;
    const text = q.q?.trim();

    const candidates = rows.flatMap((row) => {
      if (text && !matchDoctor(row, text)) return [];
      // Practices were already limited to the area; the requested clinic goes first.
      const inArea = [...row.practices]
        .sort((a, b) => Number(b.placeId === q.placeId) - Number(a.placeId === q.placeId));
      if (inArea.length === 0) return [];
      if (q.placeId && !inArea.some((p) => p.placeId === q.placeId)) return [];
      const doctor = this.toDoctor(row, now, user, inArea);
      return q.today && !doctor.seesPatientsToday ? [] : [doctor];
    });

    const sorted = sortDoctors(candidates, usedLocation, now);
    const skip = (q.page - 1) * q.pageSize;
    return {
      items: sorted.slice(skip, skip + q.pageSize) as unknown as PublicDoctor[],
      total: sorted.length,
      page: q.page,
      pageSize: q.pageSize,
      hasMore: skip + q.pageSize < sorted.length,
      usedLocation,
    };
  }

  /** One doctor with every practice (no area filter). */
  async findOne(id: string, staff = false): Promise<PublicDoctor> {
    const doctor = await this.prisma.doctor.findUnique({
      where: { id },
      omit: staff ? undefined : DOCTOR_PUBLIC_OMIT,
      // The public never sees a practice at an unpublished place (P2.1).
      include: { practices: this.practiceInclude(staff ? undefined : { place: PUBLISHED_PLACE }) },
    });
    if (!doctor) throw new NotFoundException(`Doctor ${id} not found`);
    return this.toDoctor(doctor, new Date()) as unknown as PublicDoctor;
  }

  /** The place must exist and be a clinic. */
  private async assertClinic(placeId: string) {
    const place = await this.prisma.place.findUnique({
      where: { id: placeId },
      select: { id: true, category: { select: { supportsDoctors: true } } },
    });
    if (!place) throw new BadRequestException(`Place ${placeId} not found`);
    // Was `type === CLINIC`; now any category that supports doctors (M1.2).
    if (!place.category.supportsDoctors) throw new BadRequestException('Doctors can only practise at a clinic');
  }

  private async assertDoctor(id: string) {
    const exists = await this.prisma.doctor.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException(`Doctor ${id} not found`);
  }

  private practiceFields(dto: PracticeInputDto) {
    return {
      ...(dto.fee !== undefined && { fee: dto.fee }),
      ...(dto.bookingByPhone !== undefined && { bookingByPhone: dto.bookingByPhone }),
      ...(dto.bookingPhone !== undefined && { bookingPhone: dto.bookingPhone }),
    };
  }

  /**
   * Create a doctor, optionally with a first practice (in one write). With
   * `fieldCollected` from a staff caller, collection metadata comes from the
   * token, never the body.
   */
  async create(dto: CreateDoctorDto, actor?: JwtPayload) {
    const { practice, fieldCollected, ...fields } = dto;
    if (practice) await this.assertClinic(practice.placeId);
    const collection =
      fieldCollected && actor
        ? { source: PlaceSource.FIELD, collectedAt: new Date(), collectedById: actor.sub }
        : {};
    const by = actor ? staffActor(actor, fieldCollected) : SYSTEM_ACTOR;
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.doctor.create({
        data: {
          ...fields,
          ...collection,
          ...(practice && {
            practices: {
              create: {
                placeId: practice.placeId,
                ...this.practiceFields(practice),
                ...(practice.hours && { hours: { create: practice.hours } }),
              },
            },
          }),
        },
        select: { id: true, practices: { select: PRACTICE_LOG_SELECT } },
      });
      // A first practice is a change to the clinic's page (M1.4).
      for (const p of row.practices) {
        await this.changes.record(tx, p.placeId, by, [
          { field: `practice:${row.id}`, oldValue: null, newValue: practiceValue(p) },
        ]);
      }
      return row;
    });
    return this.findOne(created.id, true);
  }

  async update(id: string, dto: UpdateDoctorDto) {
    await this.assertDoctor(id);
    await this.prisma.doctor.update({ where: { id }, data: dto });
    return this.findOne(id, true);
  }

  /** Create or update a doctor's practice at a clinic; `hours`, when sent, replaces its schedule. */
  async upsertPractice(id: string, placeId: string, dto: PracticeInputDto, actor: ChangeActor = SYSTEM_ACTOR) {
    await this.assertDoctor(id);
    await this.assertClinic(placeId);
    const fields = this.practiceFields(dto);
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.doctorPractice.findUnique({
        where: { doctorId_placeId: { doctorId: id, placeId } },
        select: PRACTICE_LOG_SELECT,
      });
      const practice = await tx.doctorPractice.upsert({
        where: { doctorId_placeId: { doctorId: id, placeId } },
        create: { doctorId: id, placeId, ...fields },
        update: fields,
        select: { id: true },
      });
      if (dto.hours) {
        await tx.practiceHours.deleteMany({ where: { practiceId: practice.id } });
        await tx.practiceHours.createMany({ data: dto.hours.map((h) => ({ ...h, practiceId: practice.id })) });
      }
      const after = await tx.doctorPractice.findUniqueOrThrow({
        where: { id: practice.id },
        select: PRACTICE_LOG_SELECT,
      });
      await this.changes.record(tx, placeId, actor, practiceChange(id, before, after));
    });
    return this.findOne(id, true);
  }

  async removePractice(id: string, placeId: string, actor: ChangeActor = SYSTEM_ACTOR) {
    const practice = await this.prisma.doctorPractice.findUnique({
      where: { doctorId_placeId: { doctorId: id, placeId } },
      select: { id: true, ...PRACTICE_LOG_SELECT },
    });
    if (!practice) throw new NotFoundException(`Doctor ${id} has no practice at place ${placeId}`);
    await this.prisma.$transaction(async (tx) => {
      await tx.doctorPractice.delete({ where: { id: practice.id } });
      await this.changes.record(tx, placeId, actor, practiceChange(id, practice, null));
    });
    return this.findOne(id, true);
  }

  async remove(id: string) {
    await this.assertDoctor(id);
    await this.prisma.doctor.delete({ where: { id } });
    return { id };
  }

  /** Staff checked this doctor just now. */
  async verify(id: string) {
    await this.assertDoctor(id);
    await this.prisma.doctor.update({ where: { id }, data: { verifiedAt: new Date() } });
    return this.findOne(id, true);
  }
}
