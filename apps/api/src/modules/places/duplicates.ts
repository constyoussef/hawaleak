import { BusinessStatus, Prisma } from '@prisma/client'
import { nameSimilarity } from './search'

/** A place this close to the new one may be the same place. */
export const DUPLICATE_RADIUS_M = 150
/** Names at least this alike (pg_trgm-style, 0..1) count as the same name. */
export const DUPLICATE_NAME_THRESHOLD = 0.4
const MAX_MATCHES = 20
const MAX_CANDIDATES = 300

export type DuplicateMatch = {
  id: string
  name: string
  nameAr: string | null
  lat: number
  lng: number
  distanceM: number
  businessStatus: BusinessStatus | null
  reason: 'name' | 'phone'
}

export type Db = Pick<Prisma.TransactionClient, '$queryRaw'>

const ARABIC_DIGIT_ZERO = 0x0660
const EXT_ARABIC_DIGIT_ZERO = 0x06f0

/**
 * The national part of a phone, digits only (no 0, 20, 0020 or +20), for
 * matching however a place's phone was typed; null when too short to mean
 * anything. Landlines count too, so this is not `normalizePhone`, which
 * only takes mobiles.
 */
export function phoneKey(input: string | undefined | null): string | null {
  if (!input) return null
  let d = input
    .replace(/[٠-٩۰-۹]/g, (c) => {
      const code = c.charCodeAt(0)
      return String(code >= EXT_ARABIC_DIGIT_ZERO ? code - EXT_ARABIC_DIGIT_ZERO : code - ARABIC_DIGIT_ZERO)
    })
    .replace(/\D/g, '')
  if (d.startsWith('0020')) d = d.slice(4)
  else if (d.startsWith('20') && d.length >= 11) d = d.slice(2)
  else if (d.startsWith('0')) d = d.slice(1)
  return d.length >= 7 ? d : null
}

/**
 * Places that may be the one being added: within 150 m with a similar Arabic
 * or English name, or listing the same phone anywhere. Every place counts,
 * whatever its status (an archived or draft one is still a duplicate). Only
 * non-identifying fields come back: never the phone.
 */
export async function findDuplicates(
  db: Db,
  q: { lat: number; lng: number; name: string; nameAr?: string | null; phone?: string | null },
): Promise<DuplicateMatch[]> {
  // use_spheroid = false (sphere maths) so distances match the haversine used elsewhere in code.
  const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography`
  const key = phoneKey(q.phone)
  const digits = Prisma.sql`regexp_replace(p."phone", '[^0-9]', '', 'g')`
  const phoneMatch = key
    ? Prisma.sql`(p."phone" IS NOT NULL AND right(${digits}, ${key.length}) = ${key})`
    : Prisma.sql`FALSE`
  const rows = await db.$queryRaw<
    {
      id: string
      name: string
      nameAr: string | null
      lat: number
      lng: number
      distanceM: number
      businessStatus: BusinessStatus | null
      phoneMatch: boolean
    }[]
  >(Prisma.sql`
    SELECT p."id", p."name", p."nameAr", p."lat", p."lng", b."status" AS "businessStatus",
           ST_Distance(p."geo", ${point}, false) AS "distanceM",
           ${phoneMatch} AS "phoneMatch"
    FROM "Place" p
    LEFT JOIN "Business" b ON b."id" = p."businessId"
    WHERE ST_DWithin(p."geo", ${point}, ${DUPLICATE_RADIUS_M}, false)
       OR ${phoneMatch}
    LIMIT ${MAX_CANDIDATES}`)

  const mine = [q.name, q.nameAr].filter((n): n is string => !!n)
  const out: DuplicateMatch[] = []
  for (const r of rows) {
    const distanceM = Math.round(r.distanceM)
    let reason: DuplicateMatch['reason'] | null = r.phoneMatch ? 'phone' : null
    if (!reason && distanceM <= DUPLICATE_RADIUS_M) {
      const theirs = [r.name, r.nameAr].filter((n): n is string => !!n)
      const best = Math.max(0, ...mine.flatMap((a) => theirs.map((b) => nameSimilarity(a, b))))
      if (best >= DUPLICATE_NAME_THRESHOLD) reason = 'name'
    }
    if (!reason) continue
    out.push({
      id: r.id,
      name: r.name,
      nameAr: r.nameAr,
      lat: r.lat,
      lng: r.lng,
      distanceM,
      businessStatus: r.businessStatus,
      reason,
    })
  }
  return out.sort((a, b) => a.distanceM - b.distanceM).slice(0, MAX_MATCHES)
}
