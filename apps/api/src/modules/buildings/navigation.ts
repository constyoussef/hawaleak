/**
 * The point a "get me there" button should aim at (ADR-052). Preference:
 * 1. the place's own entrance
 * 2. the building's primary entrance
 * 3. the building's point, when the place has no point of its own (its pin
 *    equals the building's, set with `useBuildingPoint`) and no entrance exists
 * 4. the place's own point.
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
  kind: 'ENTRANCE' | 'PLACE' | 'BUILDING'
  entranceId?: string
  description?: string | null
  descriptionAr?: string | null
}

export function navigationTarget(
  place: { lat: number; lng: number },
  entrance: NavEntrance | null | undefined,
  building:
    | { lat: number; lng: number; entrances?: NavEntrance[] }
    | null
    | undefined,
): Navigation {
  const door = entrance ?? building?.entrances?.[0]
  if (door)
    return {
      lat: door.lat,
      lng: door.lng,
      kind: 'ENTRANCE',
      entranceId: door.id,
      description: door.description,
      descriptionAr: door.descriptionAr,
    }
  if (building && building.lat === place.lat && building.lng === place.lng)
    return { lat: building.lat, lng: building.lng, kind: 'BUILDING' }
  return { lat: place.lat, lng: place.lng, kind: 'PLACE' }
}
