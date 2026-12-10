/** The "Add my business" form and what it sends (POST /businesses, GET /businesses/duplicates). */
export interface BusinessForm {
  categoryId: string | null
  nameAr: string
  name: string
  phone: string
  lat: number | null
  lng: number | null
  accuracyM: number | null
}

export const EMPTY_BUSINESS_FORM: BusinessForm = {
  categoryId: null,
  nameAr: '',
  name: '',
  phone: '',
  lat: null,
  lng: null,
  accuracyM: null,
}

/** Arabic name, a category, a phone and a position are all required. */
export const businessFormReady = (f: BusinessForm): boolean =>
  !!f.categoryId && f.nameAr.trim() !== '' && f.phone.trim() !== '' && f.lat !== null && f.lng !== null

/** The English name is optional; the API wants a name, so the Arabic one fills in. */
export function duplicatesQuery(f: BusinessForm) {
  return {
    lat: f.lat,
    lng: f.lng,
    name: f.name.trim() || f.nameAr.trim(),
    nameAr: f.nameAr.trim(),
    phone: f.phone.trim(),
  }
}

export function createDraftBody(f: BusinessForm, notDuplicateOf: string[]) {
  return {
    name: f.name.trim() || f.nameAr.trim(),
    nameAr: f.nameAr.trim(),
    primaryCategoryId: f.categoryId,
    lat: f.lat,
    lng: f.lng,
    phone: f.phone.trim(),
    notDuplicateOf,
  }
}
