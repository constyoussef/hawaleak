/**
 * Dev-only sample data for the UI prototype. Never shipped; never shown in production builds.
 * Every place, phone and offering is fictional. The Arabic text itself sits in
 * src/i18n/aiSample.ts (the i18n guard ignores that folder).
 */
import { SAMPLE } from '@/i18n/aiSample'
import type { PlaceCardItem } from './types'

/** Where the fictional user stands (the Faqous pilot area), for the map's user dot. */
export const SAMPLE_USER = { lat: 30.7233, lng: 31.7946 } as const

const inMinutes = (now: Date, m: number) => new Date(now.getTime() + m * 60_000).toISOString()

type Base = Pick<
  PlaceCardItem,
  'placeId' | 'name' | 'categorySlug' | 'lat' | 'lng' | 'distanceKm' | 'matchReason' | 'confidence'
>

/** Fields every card shares today: distance is straight-line, availability is never known. */
const card = (
  base: Base,
  rest: Partial<PlaceCardItem> & Pick<PlaceCardItem, 'openNow' | 'closesAt' | 'opensAt'>,
): PlaceCardItem => ({
  ...base,
  nameAr: base.name,
  phone: null,
  whatsapp: null,
  matchedOffering: null,
  distanceKind: 'straight_line',
  availability: 'unknown',
  availabilityCheckedAt: null,
  ...rest,
})

/** Scenario a: paper and pen. High, medium, low confidence; open, closing soon, closed. */
export function paperResults(now: Date): PlaceCardItem[] {
  return [
    card(
      {
        placeId: 'sample-copy-centre',
        name: SAMPLE.copyCentre.name,
        categorySlug: 'stationery',
        lat: 30.7261,
        lng: 31.7922,
        distanceKm: 0.8,
        matchReason: 'offering',
        confidence: 'high',
      },
      {
        openNow: true,
        closesAt: inMinutes(now, 300),
        opensAt: null,
        phone: '01000000001',
        whatsapp: '01000000001',
        matchedOffering: SAMPLE.copyCentre.offering,
      },
    ),
    card(
      {
        placeId: 'sample-bookshop',
        name: SAMPLE.bookshop.name,
        categorySlug: 'bookshop',
        lat: 30.7208,
        lng: 31.7981,
        distanceKm: 1.6,
        matchReason: 'category',
        confidence: 'medium',
      },
      { openNow: true, closesAt: inMinutes(now, 25), opensAt: null, phone: '01000000002' },
    ),
    card(
      {
        placeId: 'sample-grocery',
        name: SAMPLE.grocery.name,
        categorySlug: 'grocery',
        lat: 30.7289,
        lng: 31.8013,
        distanceKm: 2.4,
        matchReason: 'category',
        confidence: 'low',
      },
      { openNow: false, closesAt: null, opensAt: inMinutes(now, 540), phone: '01000000003' },
    ),
  ]
}

/** Scenario b: nearby pharmacies, open ones first. Every pharmacy is `high`; the app hides the label. */
export function pharmacyResults(now: Date): PlaceCardItem[] {
  const pharmacy = (
    key: 'one' | 'two' | 'three',
    km: number,
    lat: number,
    lng: number,
    hours: Pick<PlaceCardItem, 'openNow' | 'closesAt' | 'opensAt'>,
    n: number,
  ) =>
    card(
      {
        placeId: `sample-pharmacy-${key}`,
        name: SAMPLE.pharmacies[key].name,
        categorySlug: 'pharmacy',
        lat,
        lng,
        distanceKm: km,
        matchReason: 'category',
        confidence: 'high',
      },
      { ...hours, phone: `0100000010${n}`, whatsapp: `0100000010${n}` },
    )
  return [
    pharmacy('one', 0.5, 30.7249, 31.7965, { openNow: true, closesAt: null, opensAt: null }, 1),
    pharmacy('two', 1.1, 30.7231, 31.7899, { openNow: true, closesAt: inMinutes(now, 240), opensAt: null }, 2),
    pharmacy('three', 1.9, 30.7302, 31.8004, { openNow: false, closesAt: null, opensAt: inMinutes(now, 420) }, 3),
  ]
}
