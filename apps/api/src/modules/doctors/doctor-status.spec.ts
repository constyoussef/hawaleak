import { Specialty } from '@hawaleak/types';
import { doctorTier, matchDoctor, practiceStatus, sortDoctors, todaySessions, type RankDoctor } from './doctor-status';

// 2026-12-03 is a Thursday; Cairo is UTC+2 in winter.
const THU_NOON = new Date('2026-12-03T10:00:00Z'); // Thursday 12:00 Cairo
const FRI_0030_CAIRO = new Date('2026-12-03T22:30:00Z'); // Friday 00:30 Cairo, still Thursday in UTC
const THU = 4;
const FRI = 5;

describe('todaySessions', () => {
  it('returns only today\'s rows, sorted by opening time', () => {
    const hours = [
      { weekday: THU, opensMin: 1080, closesMin: 1260 },
      { weekday: THU, opensMin: 600, closesMin: 840 },
      { weekday: FRI, opensMin: 600, closesMin: 840 },
    ];
    expect(todaySessions(hours, THU_NOON)).toEqual([
      { opensMin: 600, closesMin: 840 },
      { opensMin: 1080, closesMin: 1260 },
    ]);
  });

  it('uses the Cairo weekday, not the UTC one', () => {
    const hours = [
      { weekday: THU, opensMin: 600, closesMin: 840 },
      { weekday: FRI, opensMin: 900, closesMin: 1000 },
    ];
    expect(todaySessions(hours, FRI_0030_CAIRO)).toEqual([{ opensMin: 900, closesMin: 1000 }]);
  });

  it('keeps a past-midnight row on the day it starts', () => {
    const hours = [{ weekday: THU, opensMin: 1200, closesMin: 120 }];
    expect(todaySessions(hours, THU_NOON)).toEqual([{ opensMin: 1200, closesMin: 120 }]);
    expect(todaySessions(hours, FRI_0030_CAIRO)).toEqual([]);
  });

  it('is empty without hours', () => {
    expect(todaySessions([], THU_NOON)).toEqual([]);
  });
});

describe('practiceStatus', () => {
  it('is null without hours', () => {
    expect(practiceStatus([], THU_NOON)).toBeNull();
  });

  it('says seeing patients now inside a session', () => {
    expect(practiceStatus([{ weekday: THU, opensMin: 600, closesMin: 840 }], THU_NOON)?.openNow).toBe(true);
  });

  it('is open after midnight from yesterday\'s past-midnight session', () => {
    expect(practiceStatus([{ weekday: THU, opensMin: 1200, closesMin: 120 }], FRI_0030_CAIRO)?.openNow).toBe(true);
  });
});

const practice = (over: Partial<RankDoctor['practices'][number]> = {}) => ({ status: null, today: [], ...over });
const doc = (name: string, practices: RankDoctor['practices'], hoursMissing = false): RankDoctor => ({
  name,
  nameAr: null,
  practices,
  hoursMissing,
});

describe('doctorTier / sortDoctors', () => {
  const now = THU_NOON; // 12:00 Cairo
  const openNow = doc('open', [practice({ status: { openNow: true }, today: [{ opensMin: 600, closesMin: 840 }] })]);
  const later = doc('later', [practice({ status: { openNow: false }, today: [{ opensMin: 1080, closesMin: 1260 }] })]);
  const finished = doc('finished', [practice({ status: { openNow: false }, today: [{ opensMin: 480, closesMin: 600 }] })]);
  const otherDay = doc('otherday', [practice({ status: { openNow: false } })]);
  const noHours = doc('nohours', [practice()], true);

  it('assigns tiers', () => {
    expect(doctorTier(openNow, now)).toBe(0);
    expect(doctorTier(later, now)).toBe(1);
    expect(doctorTier(finished, now)).toBe(2);
    expect(doctorTier(otherDay, now)).toBe(2);
    expect(doctorTier(noHours, now)).toBe(3);
  });

  it('orders by tier', () => {
    const sorted = sortDoctors([noHours, otherDay, later, openNow], false, now);
    expect(sorted.map((d) => d.name)).toEqual(['open', 'later', 'otherday', 'nohours']);
  });

  it('breaks ties by name without a location', () => {
    const sorted = sortDoctors([doc('b', [practice()], true), doc('a', [practice()], true)], false, now);
    expect(sorted.map((d) => d.name)).toEqual(['a', 'b']);
  });

  it('breaks ties by nearest practice with a location', () => {
    const far = doc('a', [practice({ distanceKm: 5 })], true);
    const near = doc('b', [practice({ distanceKm: 9 }), practice({ distanceKm: 1 })], true);
    expect(sortDoctors([far, near], true, now).map((d) => d.name)).toEqual(['b', 'a']);
    expect(sortDoctors([far, near], false, now).map((d) => d.name)).toEqual(['a', 'b']);
  });

  it('prefers nameAr when sorting by name', () => {
    const a = { ...doc('zzz', [practice()], true), nameAr: 'أحمد' };
    const b = { ...doc('aaa', [practice()], true), nameAr: 'يوسف' };
    expect(sortDoctors([b, a], false, now)).toEqual([a, b]);
  });
});

describe('matchDoctor', () => {
  const dentist = { name: 'Ahmed Salah', nameAr: 'أحمد صلاح', specialty: Specialty.DENTISTRY };
  const pediatrician = { name: 'Mona Adel', nameAr: 'منى عادل', specialty: Specialty.PEDIATRICS };

  it('matches the name in Arabic with normalisation', () => {
    expect(matchDoctor(dentist, 'احمد')).toBe(true); // أ -> ا
    expect(matchDoctor(dentist, 'ahmed')).toBe(true);
    expect(matchDoctor(dentist, 'منى')).toBe(false);
  });

  it('matches specialty words', () => {
    expect(matchDoctor(dentist, 'اسنان')).toBe(true);
    expect(matchDoctor(dentist, 'dentist')).toBe(true);
    expect(matchDoctor(pediatrician, 'اطفال')).toBe(true);
    expect(matchDoctor(pediatrician, 'اسنان')).toBe(false);
  });

  it('treats "doctor" words as matching every doctor', () => {
    expect(matchDoctor(dentist, 'دكتور')).toBe(true);
    expect(matchDoctor(pediatrician, 'دكتورة')).toBe(true);
    expect(matchDoctor(dentist, 'دكتور اسنان')).toBe(true);
    expect(matchDoctor(pediatrician, 'دكتور اسنان')).toBe(false);
    expect(matchDoctor(pediatrician, 'dr')).toBe(true);
  });

  it('combines a name word and a specialty word', () => {
    expect(matchDoctor(dentist, 'دكتور احمد اسنان')).toBe(true);
    expect(matchDoctor(pediatrician, 'احمد اطفال')).toBe(false);
  });

  it('tolerates a typo in a long name', () => {
    const long = { name: 'Abdelrahman Mostafa', nameAr: 'عبد الرحمن مصطفى', specialty: Specialty.GENERAL };
    expect(matchDoctor(long, 'abdelrahmn')).toBe(true);
    expect(matchDoctor(long, 'مصطفي')).toBe(true); // ى/ي
  });

  it('is false for an empty query', () => {
    expect(matchDoctor(dentist, '   ')).toBe(false);
  });
});
