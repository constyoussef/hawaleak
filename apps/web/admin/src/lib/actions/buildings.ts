"use server"

import { unstable_rethrow } from "next/navigation"
import { revalidatePath } from "next/cache"
import { ApiError, apiFetch, apiReason } from "@/lib/api"
import type { BlockingPlace, BuildingCandidate, BuildingDetail, BuildingList, BuildingListItem } from "@/lib/types/buildings"

/**
 * Building writes and the reads the place form's picker needs (BL1.5b).
 * Like the area actions they return the API's outcome instead of throwing,
 * so the reason (and the 409 candidates or blocking list) reaches the form
 * in production builds. The API checks every permission; hiding a button by
 * role is UX only.
 */
export type BuildingResult<T = { id: string }> =
  | ({ ok: true } & T)
  | {
      ok: false
      message: string | null
      /** The API's machine-readable `code` (NEARBY_BUILDINGS, FLOOR_IN_USE, ...). */
      code?: string
      conflict?: boolean
      /** NEARBY_BUILDINGS: the buildings within 25 m. */
      candidates?: BuildingCandidate[]
      /** The delete/archive 409s: the places in the way (at most 20). */
      places?: BlockingPlace[]
    }

function errorBody(err: ApiError): { code?: string; candidates?: BuildingCandidate[]; places?: BlockingPlace[] } {
  try {
    const parsed = JSON.parse(err.message) as { code?: unknown; candidates?: unknown; places?: unknown }
    return {
      ...(typeof parsed.code === "string" && { code: parsed.code }),
      ...(Array.isArray(parsed.candidates) && { candidates: parsed.candidates as BuildingCandidate[] }),
      // An older API sent a count here for BUILDING_HAS_PLACES: only a list is used.
      ...(Array.isArray(parsed.places) && { places: parsed.places as BlockingPlace[] }),
    }
  } catch {
    return {}
  }
}

async function call<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: unknown): Promise<BuildingResult<{ data: T }>> {
  try {
    const data = await apiFetch<T>(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) })
    return { ok: true, data }
  } catch (err) {
    unstable_rethrow(err) // a 401 redirects to sign-in (api.ts)
    if (err instanceof ApiError && [400, 403, 404, 409].includes(err.status)) {
      return { ok: false, message: apiReason(err), conflict: err.status === 409, ...errorBody(err) }
    }
    return { ok: false, message: null }
  }
}

const enc = encodeURIComponent
const refresh = (id?: string) => {
  revalidatePath("/[locale]/entry/buildings", "layout")
  // A place's detail shows its building, so its page is stale too.
  revalidatePath("/[locale]/entry/places", "layout")
  if (id) revalidatePath(`/[locale]/entry/buildings/${id}`, "page")
}

/** Writes: the new row (`data`) comes back so callers can read `id`. */
async function write<T extends { id: string }>(
  buildingId: string | undefined,
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<BuildingResult<{ id: string }>> {
  const res = await call<T>(path, method, body)
  if (!res.ok) return res
  refresh(buildingId ?? res.data.id)
  return { ok: true, id: res.data.id }
}

// ---- building ---------------------------------------------------------

export async function createBuilding(data: Record<string, unknown>) {
  return write<BuildingListItem>(undefined, "/buildings", "POST", data)
}

export async function updateBuilding(id: string, data: Record<string, unknown>) {
  return write(id, `/buildings/${enc(id)}`, "PATCH", data)
}

/** ADMIN only; 409 BUILDING_HAS_PLACES while live places link to it. */
export async function archiveBuilding(id: string) {
  return write(id, `/buildings/${enc(id)}/archive`, "POST")
}

export async function restoreBuilding(id: string) {
  return write(id, `/buildings/${enc(id)}/restore`, "POST")
}

// ---- entrances --------------------------------------------------------

export async function createEntrance(buildingId: string, data: Record<string, unknown>) {
  return write(buildingId, `/buildings/${enc(buildingId)}/entrances`, "POST", data)
}

export async function updateEntrance(buildingId: string, entranceId: string, data: Record<string, unknown>) {
  return write(buildingId, `/buildings/${enc(buildingId)}/entrances/${enc(entranceId)}`, "PATCH", data)
}

/** 409 ENTRANCE_IN_USE while a place uses it. */
export async function deleteEntrance(buildingId: string, entranceId: string) {
  return write(buildingId, `/buildings/${enc(buildingId)}/entrances/${enc(entranceId)}`, "DELETE")
}

// ---- floors and units -------------------------------------------------

export async function createFloor(buildingId: string, data: Record<string, unknown>) {
  return write(buildingId, `/buildings/${enc(buildingId)}/floors`, "POST", data)
}

export async function updateFloor(buildingId: string, floorId: string, data: Record<string, unknown>) {
  return write(buildingId, `/buildings/${enc(buildingId)}/floors/${enc(floorId)}`, "PATCH", data)
}

/** 409 FLOOR_IN_USE while a place sits on the floor or one of its units. */
export async function deleteFloor(buildingId: string, floorId: string) {
  return write(buildingId, `/buildings/${enc(buildingId)}/floors/${enc(floorId)}`, "DELETE")
}

export async function createUnit(buildingId: string, floorId: string, data: Record<string, unknown>) {
  return write(buildingId, `/buildings/${enc(buildingId)}/floors/${enc(floorId)}/units`, "POST", data)
}

export async function updateUnit(buildingId: string, floorId: string, unitId: string, data: Record<string, unknown>) {
  return write(buildingId, `/buildings/${enc(buildingId)}/floors/${enc(floorId)}/units/${enc(unitId)}`, "PATCH", data)
}

/** 409 UNIT_IN_USE while a place uses it. */
export async function deleteUnit(buildingId: string, floorId: string, unitId: string) {
  return write(buildingId, `/buildings/${enc(buildingId)}/floors/${enc(floorId)}/units/${enc(unitId)}`, "DELETE")
}

// ---- reads for client components (the API token stays on the server) ---

/** Non-archived buildings near a point, nearest first (radius 5-100 m). */
export async function nearbyBuildings(lat: number, lng: number, radiusM = 25) {
  const q = new URLSearchParams({ lat: String(lat), lng: String(lng), radiusM: String(radiusM) })
  const res = await call<{ items: BuildingCandidate[] }>(`/buildings/nearby?${q}`, "GET")
  return res.ok ? { ok: true as const, items: res.data.items } : { ok: false as const }
}

/** Search the non-archived buildings of an area (by slug) by name, street or landmark. */
export async function searchBuildings(area: string | null, q: string) {
  const query = new URLSearchParams({ pageSize: "10", ...(area && { area }), ...(q.trim() && { q: q.trim() }) })
  const res = await call<BuildingList>(`/buildings?${query}`, "GET")
  return res.ok ? { ok: true as const, items: res.data.items } : { ok: false as const }
}

/** One building with its entrances and floors, for the picker's floor, unit and entrance selects. */
export async function loadBuilding(id: string) {
  const res = await call<BuildingDetail>(`/buildings/${enc(id)}`, "GET")
  return res.ok ? { ok: true as const, building: res.data } : { ok: false as const }
}
