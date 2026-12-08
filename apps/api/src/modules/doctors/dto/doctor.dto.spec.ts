import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateDoctorDto, DoctorListQueryDto, PracticeInputDto } from './doctor.dto';

const check = async <T extends object>(cls: new () => T, body: object) =>
  validate(plainToInstance(cls, body), { whitelist: true, forbidNonWhitelisted: false });

describe('CreateDoctorDto', () => {
  const ok = { name: 'Ahmed', specialty: 'DENTISTRY' };

  it('accepts a minimal doctor', async () => {
    expect(await check(CreateDoctorDto, ok)).toHaveLength(0);
  });

  it('rejects an unknown specialty', async () => {
    const errors = await check(CreateDoctorDto, { ...ok, specialty: 'WIZARD' });
    expect(errors.map((e) => e.property)).toEqual(['specialty']);
  });

  it('requires a name and caps its length', async () => {
    expect((await check(CreateDoctorDto, { specialty: 'ENT' })).map((e) => e.property)).toContain('name');
    expect(await check(CreateDoctorDto, { ...ok, name: 'x'.repeat(121) })).not.toHaveLength(0);
  });

  it('rejects an unknown title', async () => {
    expect(await check(CreateDoctorDto, { ...ok, title: 'KING' })).not.toHaveLength(0);
  });

  it('allows a null fee but rejects a negative one', async () => {
    expect(await check(CreateDoctorDto, { ...ok, practice: { placeId: 'p1', fee: null } })).toHaveLength(0);
    expect(await check(CreateDoctorDto, { ...ok, practice: { placeId: 'p1', fee: 150 } })).toHaveLength(0);
    expect(await check(CreateDoctorDto, { ...ok, practice: { placeId: 'p1', fee: -5 } })).not.toHaveLength(0);
  });

  it('validates nested hours rows', async () => {
    const bad = { ...ok, practice: { placeId: 'p1', hours: [{ weekday: 9, opensMin: 0, closesMin: 10 }] } };
    expect(await check(CreateDoctorDto, bad)).not.toHaveLength(0);
    const good = { ...ok, practice: { placeId: 'p1', hours: [{ weekday: 2, opensMin: 600, closesMin: 840 }] } };
    expect(await check(CreateDoctorDto, good)).toHaveLength(0);
  });
});

describe('PracticeInputDto', () => {
  it('allows null bookingPhone, rejects a long one and a non-integer fee', async () => {
    expect(await check(PracticeInputDto, { bookingPhone: null })).toHaveLength(0);
    expect(await check(PracticeInputDto, { bookingPhone: '1'.repeat(31) })).not.toHaveLength(0);
    expect(await check(PracticeInputDto, { fee: 10.5 })).not.toHaveLength(0);
    expect(await check(PracticeInputDto, { fee: 100001 })).not.toHaveLength(0);
  });
});

describe('DoctorListQueryDto', () => {
  it('parses today/page and applies defaults', async () => {
    const dto = plainToInstance(DoctorListQueryDto, { today: 'true', lat: '30.7', lng: '31.8' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ today: true, lat: 30.7, lng: 31.8, page: 1, pageSize: 20 });
  });

  it('requires lat and lng together and a valid specialty', async () => {
    expect(await validate(plainToInstance(DoctorListQueryDto, { lat: '30.7' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(DoctorListQueryDto, { specialty: 'x' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(DoctorListQueryDto, { pageSize: '51' }))).not.toHaveLength(0);
  });
});
