import { Specialty } from '@hawaleak/types';
import { HoursRow, OpenStatus, localParts, openStatus } from '../places/hours';
import { normalizeText, tokenize, wordMatches } from '../places/search';

/** One weekly session of a doctor at a clinic (same shape as place hours). */
export type SessionRow = HoursRow;

export interface Session {
  opensMin: number;
  closesMin: number;
}

/**
 * Today's sessions (Cairo) at one practice, in order. A row that runs past
 * midnight (20:00 -> 02:00) belongs to the day it starts.
 */
export function todaySessions(hours: SessionRow[], now: Date = new Date()): Session[] {
  const { weekday } = localParts(now);
  return hours
    .filter((r) => r.weekday === weekday)
    .map((r) => ({ opensMin: r.opensMin, closesMin: r.closesMin }))
    .sort((a, b) => a.opensMin - b.opensMin);
}

/** Seeing patients now / next session; null when no hours are entered. */
export const practiceStatus = (hours: SessionRow[], now: Date = new Date()): OpenStatus | null =>
  openStatus(hours, [], now);

/** What the list order needs from one practice. */
export interface RankPractice {
  status: OpenStatus | null;
  today: Session[];
  distanceKm?: number;
}

export interface RankDoctor {
  name: string;
  nameAr: string | null;
  practices: RankPractice[];
  hoursMissing: boolean;
}

/** 0 seeing patients now, 1 a session later today, 2 has hours but not today, 3 no hours. */
export function doctorTier(d: RankDoctor, now: Date = new Date()): 0 | 1 | 2 | 3 {
  if (d.practices.some((p) => p.status?.openNow)) return 0;
  const { minute } = localParts(now);
  // A past-midnight session (closes <= opens) is still ahead until it starts.
  const later = (s: Session) => s.opensMin > minute || s.closesMin <= s.opensMin;
  if (d.practices.some((p) => p.today.some(later))) return 1;
  if (d.hoursMissing) return 3;
  return 2;
}

const nearest = (d: RankDoctor) => Math.min(...d.practices.map((p) => p.distanceKm ?? Number.POSITIVE_INFINITY));
const displayName = (d: RankDoctor) => d.nameAr ?? d.name;

/** Tier first, then nearest practice (when the point is used) or name. */
export function sortDoctors<T extends RankDoctor>(items: T[], usedLocation: boolean, now: Date = new Date()): T[] {
  const keyed = items.map((d) => ({
    d,
    tier: doctorTier(d, now),
    dist: usedLocation ? nearest(d) : 0,
  }));
  keyed.sort(
    (a, b) =>
      a.tier - b.tier || (usedLocation ? a.dist - b.dist : 0) || displayName(a.d).localeCompare(displayName(b.d)),
  );
  return keyed.map((k) => k.d);
}

/** Words people use for each specialty (Egyptian Arabic + English); normalised at use. */
export const SPECIALTY_WORDS: Record<Specialty, string[]> = {
  [Specialty.PEDIATRICS]: ['أطفال', 'اطفال', 'طفل', 'pediatric', 'children'],
  [Specialty.DENTISTRY]: ['أسنان', 'اسنان', 'سنان', 'dentist', 'dental'],
  [Specialty.INTERNAL]: ['باطنة', 'باطنه', 'باطني', 'internal'],
  [Specialty.OBGYN]: ['نسا', 'نساء', 'توليد', 'ولادة', 'gynecology', 'obgyn'],
  [Specialty.OPHTHALMOLOGY]: ['عيون', 'رمد', 'eye'],
  [Specialty.ENT]: ['أنف', 'أذن', 'حنجرة', 'انف واذن', 'ent'],
  [Specialty.DERMATOLOGY]: ['جلدية', 'جلديه', 'جلد', 'dermatology', 'skin'],
  [Specialty.ORTHOPEDICS]: ['عظام', 'عظم', 'orthopedic'],
  [Specialty.CARDIOLOGY]: ['قلب', 'cardiology', 'heart'],
  [Specialty.NEUROLOGY]: ['مخ', 'أعصاب', 'اعصاب', 'neurology'],
  [Specialty.PSYCHIATRY]: ['نفسية', 'نفسي', 'psychiatry'],
  [Specialty.UROLOGY]: ['مسالك', 'بولية', 'urology'],
  [Specialty.SURGERY]: ['جراحة', 'جراح', 'surgery'],
  [Specialty.CHEST]: ['صدر', 'صدرية', 'chest'],
  [Specialty.GENERAL]: ['ممارس عام', 'عام', 'general'],
};

/** Words that mean "a doctor" and so match every doctor. */
const GENERIC_WORDS = new Set(['دكتور', 'دكتوره', 'طبيب', 'doctor', 'dr'].map(normalizeText));

export interface SearchableDoctor {
  name: string;
  nameAr: string | null;
  specialty: string;
}

/**
 * Every query word must match the doctor's name or specialty words
 * (substring, or trigram similarity for typos). "دكتور أسنان" = dentists.
 */
export function matchDoctor(doctor: SearchableDoctor, query: string): boolean {
  const queryWords = tokenize(query);
  if (queryWords.length === 0) return false;
  const nameWords = [doctor.name, doctor.nameAr].flatMap((n) => (n ? tokenize(n) : []));
  const specialtyWords = [...(SPECIALTY_WORDS[doctor.specialty as Specialty] ?? []), doctor.specialty].flatMap(
    tokenize,
  );
  return queryWords.every(
    (qw) => GENERIC_WORDS.has(qw) || wordMatches(qw, nameWords) || wordMatches(qw, specialtyWords),
  );
}
