import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type { OwnerPlace } from '@hawaleak/types';
import { PrismaService } from '../../prisma.service';
import { BusinessAccess } from '../business/business-access.service';
import { diffFields, ownerActor } from '../changes/change-diff';
import { ChangesService } from '../changes/changes.service';
import { DoctorsService } from '../doctors/doctors.service';
import { PracticeInputDto } from '../doctors/dto/doctor.dto';
import { SetHoursDto } from '../places/dto/hours.dto';
import { PlacesService } from '../places/places.service';
import { LEGACY_ONLY, PUBLIC_OMIT, hoursInclude, withOpenStatus } from '../places/place-response';
import { OwnerUpdatePlaceDto, StatusOverrideDto } from './dto/owner.dto';

/** Owners see which business a branch belongs to (the Business app filters by it). */
const OWNER_OMIT = { ...PUBLIC_OMIT, businessId: false } as const;

const MAX_OVERRIDE_MS = 24 * 3_600_000;

@Injectable()
export class OwnerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly places: PlacesService,
    private readonly doctors: DoctorsService,
    private readonly config: ConfigService,
    private readonly changes: ChangesService,
    private readonly access: BusinessAccess,
  ) {}

  /** Write owner fields and log each change (M1.4; phone/WhatsApp wait for review). */
  private async write(placeId: string, userId: string, data: Prisma.PlaceUncheckedUpdateInput) {
    const before = await this.prisma.place.findUniqueOrThrow({ where: { id: placeId } });
    await this.prisma.$transaction(async (tx) => {
      await tx.place.update({ where: { id: placeId }, data });
      await this.changes.record(tx, placeId, ownerActor(userId), diffFields(before, data));
    });
  }

  /**
   * The single ownership check (P1.4): an active membership of the place's
   * business that may edit this branch. A place that is missing or not the
   * caller's gives the same 404, so non-members can't tell which ids exist.
   */
  async assertOwns(placeId: string, userId: string) {
    await this.access.requirePlace(userId, placeId, 'branch.edit');
  }

  private toOwnerPlace(row: Parameters<typeof withOpenStatus>[0] & Record<string, any>): OwnerPlace {
    return {
      ...withOpenStatus(row),
      statusOverride: row.statusOverride ?? null,
      overrideUntil: row.overrideUntil ? row.overrideUntil.toISOString() : null,
    } as unknown as OwnerPlace;
  }

  /**
   * Every place the caller may see, through any of their memberships:
   * `business.view`, which every role holds (STAFF and VIEWER included).
   * Seeing a branch is not editing it: every write below still goes through
   * `assertOwns`, which needs `branch.edit`.
   */
  async list(userId: string, legacyOnly = false) {
    const mine = await this.access.placeFilter(userId, 'business.view');
    if (!mine) return { items: [] };
    const rows = await this.prisma.place.findMany({
      where: { ...mine, ...(legacyOnly && LEGACY_ONLY) },
      orderBy: { createdAt: 'asc' },
      omit: OWNER_OMIT,
      include: hoursInclude(),
    });
    return { items: rows.map((r) => this.toOwnerPlace(r)) };
  }

  /** Load an owned place (callers have already passed assertOwns). */
  private async load(placeId: string) {
    const row = await this.prisma.place.findUniqueOrThrow({
      where: { id: placeId },
      omit: OWNER_OMIT,
      include: hoursInclude(),
    });
    return this.toOwnerPlace(row);
  }

  /** Read one branch: any member who may see it (`business.view`); same 404 for everyone else. */
  async findOne(placeId: string, userId: string) {
    await this.access.requirePlace(userId, placeId, 'business.view');
    return this.load(placeId);
  }

  /** Writes only the fields an owner may change, copied one by one. */
  async update(placeId: string, userId: string, dto: OwnerUpdatePlaceDto) {
    await this.assertOwns(placeId, userId);
    const data: Prisma.PlaceUncheckedUpdateInput = {};
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.whatsapp !== undefined) data.whatsapp = dto.whatsapp;
    if (dto.coverImage !== undefined) data.coverImage = this.ownPhoto(dto.coverImage);
    if (dto.images !== undefined) data.images = dto.images.map((u) => this.ownPhoto(u)!);
    if (dto.menuUrl !== undefined) data.menuUrl = dto.menuUrl;
    if (dto.offerings !== undefined) data.offerings = dto.offerings;
    if (dto.hasDelivery !== undefined) data.hasDelivery = dto.hasDelivery;
    if (dto.landmark !== undefined) data.landmark = dto.landmark;
    if (dto.landmarkAr !== undefined) data.landmarkAr = dto.landmarkAr;
    if (dto.accessNotes !== undefined) data.accessNotes = dto.accessNotes;
    if (dto.accessNotesAr !== undefined) data.accessNotesAr = dto.accessNotesAr;
    await this.write(placeId, userId, data);
    return this.load(placeId);
  }

  /**
   * Photos an owner sets must be our own uploads (POST /uploads/presign →
   * `<R2_PUBLIC_BASE_URL>/places/…`), never arbitrary URLs on a public
   * profile. The menu link may point elsewhere (e.g. a Facebook menu).
   */
  private ownPhoto(url: string | null): string | null {
    if (url === null) return null;
    const base = this.config.get<string>('R2_PUBLIC_BASE_URL')?.replace(/\/$/, '');
    if (!base || !url.startsWith(`${base}/places/`)) {
      throw new BadRequestException('Photos must be uploaded through the app');
    }
    return url;
  }

  async setHours(placeId: string, userId: string, dto: SetHoursDto) {
    await this.assertOwns(placeId, userId);
    await this.places.setHours(placeId, dto, ownerActor(userId)); // its return is the staff view; not sent to owners
    return this.load(placeId);
  }

  async setStatus(placeId: string, userId: string, dto: StatusOverrideDto, now = new Date()) {
    await this.assertOwns(placeId, userId);
    let data: {
      statusOverride: StatusOverrideDto['status'];
      overrideUntil: Date | null;
    };
    if (dto.status === null) {
      data = { statusOverride: null, overrideUntil: null };
    } else {
      if (!dto.until) throw new BadRequestException('until is required with a status');
      const until = new Date(dto.until);
      if (isNaN(until.getTime())) throw new BadRequestException('until is not a valid date');
      if (until.getTime() <= now.getTime()) throw new BadRequestException('until must be in the future');
      if (until.getTime() > now.getTime() + MAX_OVERRIDE_MS) {
        throw new BadRequestException('until must be at most 24 hours ahead');
      }
      data = { statusOverride: dto.status, overrideUntil: until };
    }
    // Logged, but not reviewable or revertible: it expires within 24 h.
    await this.write(placeId, userId, data);
    return this.load(placeId);
  }

  /** Update a doctor's practice at an owned clinic; owners can't add doctors or practices. */
  async setPractice(placeId: string, doctorId: string, userId: string, dto: PracticeInputDto) {
    await this.assertOwns(placeId, userId);
    const practice = await this.prisma.doctorPractice.findUnique({
      where: { doctorId_placeId: { doctorId, placeId } },
      select: { id: true },
    });
    if (!practice) throw new NotFoundException(`Doctor ${doctorId} has no practice at place ${placeId}`);
    await this.doctors.upsertPractice(doctorId, placeId, dto, ownerActor(userId));
    return this.doctors.findOne(doctorId, false);
  }
}
