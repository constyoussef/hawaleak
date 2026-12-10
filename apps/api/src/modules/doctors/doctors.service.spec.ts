import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlaceSource, PlaceType, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma.service';
import { AreaService, PUBLISHED_PLACE } from '../area/area.service';
import { FAQOUS_AREA, fakeAreaService } from '../area/testing';
import { DOCTOR_PUBLIC_OMIT, DoctorsService } from './doctors.service';
import { DoctorListQueryDto } from './dto/doctor.dto';
import { ChangesService } from '../changes/changes.service';
import { fakeChangesService } from '../changes/testing';

const AREA = FAQOUS_AREA;
const placeAt = (id: string, lat: number, lng: number) => ({
  id,
  type: PlaceType.CLINIC,
  name: id,
  nameAr: null,
  lat,
  lng,
  district: null,
  address: null,
  addressAr: null,
  phone: null,
  whatsapp: null,
});
const IN_AREA = placeAt('in', 30.73, 31.8);
const NEAR_BOX_OUTSIDE_RADIUS = placeAt('corner', AREA.lat + 0.1, AREA.lng + 0.12); // in the box, ~16 km away

const practice = (placeId: string, place: ReturnType<typeof placeAt>, hours: object[] = []) => ({
  id: `pr-${placeId}`,
  doctorId: 'd1',
  placeId,
  place,
  fee: 150,
  bookingByPhone: true,
  bookingPhone: null,
  hours: hours.map((h, i) => ({ id: `h${i}`, practiceId: `pr-${placeId}`, ...h })),
});
const doctor = (id: string, name: string, specialty: string, practices: ReturnType<typeof practice>[]) => ({
  id,
  name,
  nameAr: null,
  title: 'DOCTOR',
  specialty,
  practices,
  verifiedAt: null,
  updatedAt: new Date('2026-12-01T00:00:00Z'),
  createdAt: new Date('2026-12-01T00:00:00Z'),
});

const query = (over: Partial<DoctorListQueryDto> = {}): DoctorListQueryDto =>
  Object.assign(new DoctorListQueryDto(), { page: 1, pageSize: 20 }, over);

describe('DoctorsService', () => {
  let service: DoctorsService;
  const tx = {
    doctorPractice: { upsert: jest.fn(), findUnique: jest.fn(), findUniqueOrThrow: jest.fn() },
    practiceHours: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn(),
    doctor: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    doctorPractice: { findUnique: jest.fn(), delete: jest.fn() },
    place: { findUnique: jest.fn() },
  };
  let area = fakeAreaService();

  let changes = fakeChangesService();

  beforeEach(async () => {
    jest.resetAllMocks();
    changes = fakeChangesService();
    area = fakeAreaService();
    // The transaction client: tx's practice mocks plus prisma's doctor and delete spies.
    prisma.$transaction.mockImplementation((cb: (t: unknown) => unknown) =>
      cb({
        ...tx,
        doctor: prisma.doctor,
        doctorPractice: { ...tx.doctorPractice, delete: prisma.doctorPractice.delete },
      }),
    );
    const moduleRef = await Test.createTestingModule({
      providers: [
        DoctorsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ChangesService, useValue: changes },
        { provide: AreaService, useValue: area },
      ],
    }).compile();
    service = moduleRef.get(DoctorsService);
  });

  describe('list', () => {
    it('limits doctors and their practices to places in the area (by areaId, M1.3)', async () => {
      // The query returns only in-area practices; doctors left with none are dropped.
      prisma.doctor.findMany.mockResolvedValue([
        doctor('d1', 'A', 'DENTISTRY', [practice('in', IN_AREA)]),
        doctor('d2', 'B', 'DENTISTRY', []),
      ]);
      const res = await service.list(query());
      const arg = prisma.doctor.findMany.mock.calls[0][0];
      // The public also needs a published branch of a visible business (P2.1).
      const publicPlace = { place: { areaId: AREA.id, ...PUBLISHED_PLACE } };
      expect(arg.where.practices.some).toEqual(publicPlace);
      expect(arg.include.practices.where).toEqual(publicPlace);
      expect(res.items.map((d) => d.id)).toEqual(['d1']);
      expect(res.items[0].practices.map((p) => p.place.id)).toEqual(['in']);
      expect(res.total).toBe(1);
      expect(res.usedLocation).toBe(false);
      expect(res.items[0].practices[0]).not.toHaveProperty('distanceKm');
    });

    it('staff list does not apply the published filter', async () => {
      prisma.doctor.findMany.mockResolvedValue([]);
      await service.list(query(), true);
      const arg = prisma.doctor.findMany.mock.calls[0][0];
      expect(arg.where.practices.some).toEqual({ place: { areaId: AREA.id } });
    });

    it('passes specialty and placeId to the query and keeps anonymous rows free of internal fields', async () => {
      prisma.doctor.findMany.mockResolvedValue([]);
      await service.list(query({ specialty: 'DENTISTRY' as never, placeId: 'in' }));
      const arg = prisma.doctor.findMany.mock.calls[0][0];
      expect(arg.where.specialty).toBe('DENTISTRY');
      expect(arg.where.practices.some.placeId).toBe('in');
      expect(arg.omit).toEqual(DOCTOR_PUBLIC_OMIT);
      expect(arg.take).toBe(1000);
    });

    it('scopes a placeId list to the place\'s own area unless ?area= is given', async () => {
      prisma.doctor.findMany.mockResolvedValue([]);
      await service.list(query({ placeId: 'in' }), true);
      expect(area.ofPlace).toHaveBeenCalledWith('in', true);
      expect(area.forQuery).not.toHaveBeenCalled();

      await service.list(query({ placeId: 'in', area: 'faqous' }));
      expect(area.forQuery).toHaveBeenCalledWith('faqous', false);
    });

    it('returns nothing when the place is unknown or its area is hidden', async () => {
      area.ofPlace.mockResolvedValue(null);
      const res = await service.list(query({ placeId: 'x' }));
      expect(res).toMatchObject({ items: [], total: 0 });
      expect(prisma.doctor.findMany).not.toHaveBeenCalled();
    });

    it('staff get everything', async () => {
      prisma.doctor.findMany.mockResolvedValue([]);
      await service.list(query(), true);
      expect(prisma.doctor.findMany.mock.calls[0][0].omit).toBeUndefined();
    });

    it('lists the requested clinic first and drops doctors not at it', async () => {
      const other = placeAt('other', 30.74, 31.81);
      prisma.doctor.findMany.mockResolvedValue([
        doctor('d1', 'A', 'ENT', [practice('other', other), practice('in', IN_AREA)]),
        doctor('d2', 'B', 'ENT', [practice('other', other)]),
      ]);
      const res = await service.list(query({ placeId: 'in' }));
      expect(res.items.map((d) => d.id)).toEqual(['d1']);
      expect(res.items[0].practices.map((p) => p.place.id)).toEqual(['in', 'other']);
    });

    it('today=true keeps only doctors with a session today (Cairo)', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-03T10:00:00Z')); // Thursday
      try {
        prisma.doctor.findMany.mockResolvedValue([
          doctor('d1', 'A', 'ENT', [practice('in', IN_AREA, [{ weekday: 4, opensMin: 1080, closesMin: 1260 }])]),
          doctor('d2', 'B', 'ENT', [practice('in', IN_AREA, [{ weekday: 5, opensMin: 1080, closesMin: 1260 }])]),
          doctor('d3', 'C', 'ENT', [practice('in', IN_AREA)]),
        ]);
        const res = await service.list(query({ today: true }));
        expect(res.items.map((d) => d.id)).toEqual(['d1']);
        expect(res.items[0].seesPatientsToday).toBe(true);
        expect(res.items[0].practices[0].today).toEqual([{ opensMin: 1080, closesMin: 1260 }]);

        const all = await service.list(query());
        expect(all.items.map((d) => [d.id, d.hoursMissing])).toEqual([
          ['d1', false],
          ['d2', false],
          ['d3', true],
        ]);
      } finally {
        jest.useRealTimers();
      }
    });

    it('filters by q and adds rounded distances when the point is near the area', async () => {
      prisma.doctor.findMany.mockResolvedValue([
        doctor('d1', 'A', 'DENTISTRY', [practice('in', IN_AREA)]),
        doctor('d2', 'B', 'PEDIATRICS', [practice('in', IN_AREA)]),
      ]);
      const res = await service.list(query({ q: 'دكتور اسنان', lat: AREA.lat, lng: AREA.lng }));
      expect(res.items.map((d) => d.id)).toEqual(['d1']);
      expect(res.usedLocation).toBe(true);
      expect(typeof res.items[0].practices[0].distanceKm).toBe('number');
    });

    it('ignores a point far outside the area', async () => {
      prisma.doctor.findMany.mockResolvedValue([doctor('d1', 'A', 'ENT', [practice('in', IN_AREA)])]);
      const res = await service.list(query({ lat: 31.2, lng: 29.9 }));
      expect(res.usedLocation).toBe(false);
    });

    it('paginates in memory', async () => {
      prisma.doctor.findMany.mockResolvedValue(
        ['a', 'b', 'c'].map((n, i) => doctor(`d${i}`, n, 'ENT', [practice('in', IN_AREA)])),
      );
      const res = await service.list(query({ page: 2, pageSize: 2 }));
      expect(res).toMatchObject({ total: 3, page: 2, pageSize: 2, hasMore: false });
      expect(res.items).toHaveLength(1);
    });

    it('rejects a lone lat', async () => {
      await expect(service.list(query({ lat: 30 }))).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('findOne', () => {
    it('404s for an unknown doctor', async () => {
      prisma.doctor.findUnique.mockResolvedValue(null);
      await expect(service.findOne('nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('omits internal fields for anonymous callers and keeps every practice', async () => {
      prisma.doctor.findUnique.mockResolvedValue(
        doctor('d1', 'A', 'ENT', [practice('corner', NEAR_BOX_OUTSIDE_RADIUS), practice('in', IN_AREA)]),
      );
      const res = await service.findOne('d1');
      expect(prisma.doctor.findUnique.mock.calls[0][0].omit).toEqual(DOCTOR_PUBLIC_OMIT);
      expect(res.practices).toHaveLength(2);
      expect(res).not.toHaveProperty('notes');
      await service.findOne('d1', true);
      expect(prisma.doctor.findUnique.mock.calls[1][0].omit).toBeUndefined();
    });

    it('lists only practices at published places for the public; staff see all', async () => {
      prisma.doctor.findUnique.mockResolvedValue(doctor('d1', 'A', 'ENT', []));
      await service.findOne('d1');
      expect(prisma.doctor.findUnique.mock.calls[0][0].include.practices.where).toEqual({
        place: PUBLISHED_PLACE,
      });
      await service.findOne('d1', true);
      expect(prisma.doctor.findUnique.mock.calls[1][0].include.practices.where).toBeUndefined();
    });
  });

  describe('create', () => {
    const actor = { sub: 'u1', role: UserRole.DATA_ENTRY, email: 'x@y.z' };
    beforeEach(() => {
      prisma.doctor.create.mockResolvedValue({ id: 'd1', practices: [] });
      prisma.doctor.findUnique.mockResolvedValue(doctor('d1', 'A', 'ENT', []));
    });

    it('sets collection fields from the actor with fieldCollected', async () => {
      await service.create({ name: 'A', specialty: 'ENT' as never, fieldCollected: true }, actor);
      const data = prisma.doctor.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ source: PlaceSource.FIELD, collectedById: 'u1' });
      expect(data.collectedAt).toBeInstanceOf(Date);
      expect(data).not.toHaveProperty('fieldCollected');
    });

    it('does not set collection fields without fieldCollected', async () => {
      await service.create({ name: 'A', specialty: 'ENT' as never }, actor);
      const data = prisma.doctor.create.mock.calls[0][0].data;
      expect(data).not.toHaveProperty('source');
      expect(data).not.toHaveProperty('collectedById');
    });

    it('creates the practice and hours in the same write', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'in', category: { supportsDoctors: true } });
      const hours = [{ weekday: 1, opensMin: 600, closesMin: 840 }];
      await service.create(
        { name: 'A', specialty: 'ENT' as never, practice: { placeId: 'in', fee: 100, hours } },
        actor,
      );
      expect(prisma.doctor.create.mock.calls[0][0].data.practices).toEqual({
        create: { placeId: 'in', fee: 100, hours: { create: hours } },
      });
    });

    it('logs a first practice as a change on the clinic (M1.4)', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'in', category: { supportsDoctors: true } });
      const logged = { placeId: 'in', fee: 100, bookingByPhone: false, bookingPhone: null, hours: [] };
      prisma.doctor.create.mockResolvedValue({ id: 'd1', practices: [logged] });
      await service.create({ name: 'A', specialty: 'ENT' as never, practice: { placeId: 'in', fee: 100 } }, actor);
      expect(changes.record).toHaveBeenCalledWith(
        expect.anything(),
        'in',
        { id: 'u1', role: UserRole.DATA_ENTRY, source: 'COLLECTOR' },
        [
          {
            field: 'practice:d1',
            oldValue: null,
            newValue: { fee: 100, bookingByPhone: false, bookingPhone: null, hours: [] },
          },
        ],
      );
    });

    it('rejects a non-clinic or missing place', async () => {
      prisma.place.findUnique.mockResolvedValueOnce({ id: 'ph', category: { supportsDoctors: false } });
      await expect(
        service.create({ name: 'A', specialty: 'ENT' as never, practice: { placeId: 'ph' } }, actor),
      ).rejects.toBeInstanceOf(BadRequestException);
      prisma.place.findUnique.mockResolvedValueOnce(null);
      await expect(
        service.create({ name: 'A', specialty: 'ENT' as never, practice: { placeId: 'x' } }, actor),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.doctor.create).not.toHaveBeenCalled();
    });
  });

  describe('update / verify / remove', () => {
    it('404 when the doctor is missing', async () => {
      prisma.doctor.findUnique.mockResolvedValue(null);
      await expect(service.update('x', { name: 'B' })).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.verify('x')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.remove('x')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.doctor.update).not.toHaveBeenCalled();
      expect(prisma.doctor.delete).not.toHaveBeenCalled();
    });

    it('verify stamps verifiedAt; remove returns the id', async () => {
      prisma.doctor.findUnique.mockResolvedValue(doctor('d1', 'A', 'ENT', []));
      await service.verify('d1');
      expect(prisma.doctor.update.mock.calls[0][0].data.verifiedAt).toBeInstanceOf(Date);
      await expect(service.remove('d1')).resolves.toEqual({ id: 'd1' });
    });
  });

  describe('practices', () => {
    beforeEach(() => {
      prisma.doctor.findUnique.mockResolvedValue(doctor('d1', 'A', 'ENT', []));
      prisma.place.findUnique.mockResolvedValue({ id: 'in', category: { supportsDoctors: true } });
      tx.doctorPractice.upsert.mockResolvedValue({ id: 'pr1' });
      tx.doctorPractice.findUnique.mockResolvedValue(null);
      tx.doctorPractice.findUniqueOrThrow.mockResolvedValue({
        placeId: 'in',
        fee: 200,
        bookingByPhone: false,
        bookingPhone: null,
        hours: [],
      });
    });

    it('PUT logs old → new on the clinic with the actor; nothing when unchanged', async () => {
      const before = { placeId: 'in', fee: 150, bookingByPhone: false, bookingPhone: null, hours: [] };
      tx.doctorPractice.findUnique.mockResolvedValue(before);
      const actor = { id: 'o1', role: UserRole.PLACE_OWNER, source: 'OWNER' as const };
      await service.upsertPractice('d1', 'in', { fee: 200 }, actor);
      expect(changes.record).toHaveBeenCalledWith(expect.anything(), 'in', actor, [
        {
          field: 'practice:d1',
          oldValue: { fee: 150, bookingByPhone: false, bookingPhone: null, hours: [] },
          newValue: { fee: 200, bookingByPhone: false, bookingPhone: null, hours: [] },
        },
      ]);
      tx.doctorPractice.findUnique.mockResolvedValue({ ...before, fee: 200 });
      await service.upsertPractice('d1', 'in', { fee: 200 }, actor);
      expect(changes.record).toHaveBeenLastCalledWith(expect.anything(), 'in', actor, []);
    });

    it('PUT replaces the hours in a transaction', async () => {
      const hours = [{ weekday: 1, opensMin: 600, closesMin: 840 }];
      await service.upsertPractice('d1', 'in', { fee: null, hours });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.doctorPractice.upsert.mock.calls[0][0]).toMatchObject({
        where: { doctorId_placeId: { doctorId: 'd1', placeId: 'in' } },
        update: { fee: null },
      });
      expect(tx.practiceHours.deleteMany).toHaveBeenCalledWith({ where: { practiceId: 'pr1' } });
      expect(tx.practiceHours.createMany).toHaveBeenCalledWith({ data: [{ ...hours[0], practiceId: 'pr1' }] });
    });

    it('PUT without hours leaves them alone', async () => {
      await service.upsertPractice('d1', 'in', { fee: 200 });
      expect(tx.practiceHours.deleteMany).not.toHaveBeenCalled();
    });

    it('PUT rejects a non-clinic and 404s an unknown doctor', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'ph', category: { supportsDoctors: false } });
      await expect(service.upsertPractice('d1', 'ph', {})).rejects.toBeInstanceOf(BadRequestException);
      prisma.doctor.findUnique.mockResolvedValue(null);
      await expect(service.upsertPractice('nope', 'in', {})).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('DELETE removes the practice, 404 when missing', async () => {
      prisma.doctorPractice.findUnique.mockResolvedValueOnce({
        id: 'pr1',
        placeId: 'in',
        fee: 100,
        bookingByPhone: false,
        bookingPhone: null,
        hours: [],
      });
      await service.removePractice('d1', 'in');
      expect(prisma.doctorPractice.delete).toHaveBeenCalledWith({ where: { id: 'pr1' } });
      expect(changes.record.mock.calls[0][3]).toEqual([
        expect.objectContaining({ field: 'practice:d1', newValue: null }),
      ]);
      prisma.doctorPractice.findUnique.mockResolvedValueOnce(null);
      await expect(service.removePractice('d1', 'zz')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
