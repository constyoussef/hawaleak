import type { OpenStatus, PlaceHoursRow, PlaceType } from "./place"

/** Stored values for a doctor's specialty; clients own the labels. */
export enum Specialty {
  PEDIATRICS = "PEDIATRICS",
  DENTISTRY = "DENTISTRY",
  INTERNAL = "INTERNAL",
  OBGYN = "OBGYN",
  OPHTHALMOLOGY = "OPHTHALMOLOGY",
  ENT = "ENT",
  DERMATOLOGY = "DERMATOLOGY",
  ORTHOPEDICS = "ORTHOPEDICS",
  CARDIOLOGY = "CARDIOLOGY",
  NEUROLOGY = "NEUROLOGY",
  PSYCHIATRY = "PSYCHIATRY",
  UROLOGY = "UROLOGY",
  SURGERY = "SURGERY",
  CHEST = "CHEST",
  GENERAL = "GENERAL",
}

/** دكتور · أستاذ دكتور · استشاري · أخصائي */
export enum DoctorTitle {
  DOCTOR = "DOCTOR",
  PROFESSOR = "PROFESSOR",
  CONSULTANT = "CONSULTANT",
  SPECIALIST = "SPECIALIST",
}

/** The clinic a practice is at (public place fields a doctor row needs). */
export interface PracticePlace {
  id: string
  type: PlaceType
  name: string
  nameAr: string | null
  lat: number
  lng: number
  district: string | null
  address: string | null
  addressAr: string | null
  phone: string | null
  whatsapp: string | null
}

/** A doctor at one clinic. */
export interface DoctorPracticeInfo {
  id: string
  place: PracticePlace
  /** Consultation fee at this clinic, whole EGP. */
  fee: number | null
  bookingByPhone: boolean
  /** Only when it differs from the clinic's phone. */
  bookingPhone: string | null
  hours: PlaceHoursRow[]
  /** Seeing patients now / next session, Cairo time; null when no hours are entered. */
  status: OpenStatus | null
  /** Today's sessions (Cairo), in order; empty when none today. */
  today: { opensMin: number; closesMin: number }[]
  /** Present when the request's point was used. */
  distanceKm?: number
}

/** GET /doctors items and GET /doctors/:id. */
export interface PublicDoctor {
  id: string
  name: string
  nameAr: string | null
  title: DoctorTitle
  specialty: Specialty
  practices: DoctorPracticeInfo[]
  /** Some practice has a session today (Cairo). */
  seesPatientsToday: boolean
  /** No practice has hours yet: show "المواعيد مش متسجلة". */
  hoursMissing: boolean
  verifiedAt: string | null
  updatedAt: string
}

/** GET /doctors */
export interface DoctorListQuery {
  /**
   * Area slug (M1.3). Absent: the clinic's own area with `placeId`, else
   * the API's default area.
   */
  area?: string
  specialty?: Specialty
  /** Only doctors with a session today. */
  today?: boolean
  /** Name or specialty words, Arabic-normalised like place search. */
  q?: string
  /** Doctors practising at one clinic. */
  placeId?: string
  lat?: number
  lng?: number
  page?: number
  pageSize?: number
}

/**
 * Ordered: seeing patients now, later today, other days, no hours yet;
 * then nearest (when the point is used) or by name.
 */
export interface DoctorListResponse {
  items: PublicDoctor[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
  usedLocation: boolean
}

/** A practice's fee, booking and weekly hours (staff). */
export interface PracticeInput {
  fee?: number | null
  bookingByPhone?: boolean
  bookingPhone?: string | null
  /** Replaces the practice's weekly hours when sent. */
  hours?: PlaceHoursRow[]
}

/** POST /doctors (staff). With `practice`, the doctor is added to that clinic. */
export interface DoctorInput {
  name: string
  nameAr?: string
  title?: DoctorTitle
  specialty: Specialty
  notes?: string
  /** Asks the server to record source/collector from the token. */
  fieldCollected?: boolean
  practice?: PracticeInput & { placeId: string }
}
