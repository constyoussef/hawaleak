/**
 * The point "get me there" will aim at (ADR-052), shown read-only in the
 * place form. A copy of `apps/api/src/modules/buildings/navigation.ts`:
 * THE API STAYS AUTHORITATIVE. This only previews what it will answer after
 * the save; keep the two in step (the tests mirror the API's cases).
 *
 * Preference: 1. the place's own entrance, 2. the building's primary
 * entrance, 3. the building's point when the place's pin equals it and no
 * entrance exists, 4. the place's own point.
 */
export interface NavEntrance {
  id: string
  lat: number
  lng: number
  description: string | null
  descriptionAr: string | null
}

export interface Navigation {
  lat: number
  lng: number
  kind: "ENTRANCE" | "PLACE" | "BUILDING"
  entranceId?: string
  description?: string | null
  descriptionAr?: string | null
}

export function navigationTarget(
  place: { lat: number; lng: number },
  entrance: NavEntrance | null | undefined,
  building: { lat: number; lng: number; entrances?: NavEntrance[] } | null | undefined,
): Navigation {
  const door = entrance ?? building?.entrances?.[0]
  if (door)
    return {
      lat: door.lat,
      lng: door.lng,
      kind: "ENTRANCE",
      entranceId: door.id,
      description: door.description,
      descriptionAr: door.descriptionAr,
    }
  if (building && building.lat === place.lat && building.lng === place.lng)
    return { lat: building.lat, lng: building.lng, kind: "BUILDING" }
  return { lat: place.lat, lng: place.lng, kind: "PLACE" }
}

type BuildingWithEntrances = { lat: number; lng: number; entrances: (NavEntrance & { isPrimary: boolean })[] }

/**
 * The form's view: the building's full entrance list is reduced to its
 * primary one first (the API only loads that), then the same rule applies.
 */
export function previewNavigation(
  place: { lat: number; lng: number },
  building: BuildingWithEntrances | null | undefined,
  entranceId: string | null | undefined,
): Navigation {
  if (!building) return navigationTarget(place, null, null)
  const own = entranceId ? building.entrances.find((e) => e.id === entranceId) : undefined
  const primary = building.entrances.find((e) => e.isPrimary)
  return navigationTarget(place, own, { lat: building.lat, lng: building.lng, entrances: primary ? [primary] : [] })
}
