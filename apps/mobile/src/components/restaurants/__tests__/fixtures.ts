import { BUILTIN_CATEGORIES } from '@/lib/categories'
import type { Category, PublicPlace } from '@hawaleak/types'

export const restaurantCategory = BUILTIN_CATEGORIES.find((c) => c.slug === 'restaurant') as Category
export const pharmacyCategory = BUILTIN_CATEGORIES.find((c) => c.slug === 'pharmacy') as Category

/** A restaurant as the API returns it; override what a test cares about. */
export function restaurant(over: Partial<PublicPlace> & Record<string, unknown> = {}): PublicPlace {
  return {
    id: 'r1',
    type: 'RESTAURANT',
    categoryId: restaurantCategory.id,
    category: restaurantCategory,
    attributes: {},
    name: 'Tayeb',
    nameAr: 'كشري الطيب',
    lat: 30,
    lng: 31,
    address: null,
    addressAr: null,
    district: null,
    coverImage: null,
    images: [],
    phone: null,
    whatsapp: null,
    rating: 4.5,
    updatedAt: new Date().toISOString(),
    openStatus: { openNow: true, closesAt: new Date(Date.now() + 5 * 3600_000).toISOString() },
    hours: [],
    hoursExceptions: [],
    hasDelivery: false,
    isOpen24Hours: false,
    ...over,
  } as unknown as PublicPlace
}
