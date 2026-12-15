// Mirrors the cases in apps/api/src/modules/buildings/buildings.spec.ts (navigation precedence).
import assert from "node:assert/strict"
import { test } from "node:test"
import { navigationTarget, previewNavigation } from "./navigation.ts"

const door = (id, lat) => ({ id, lat, lng: 31.5, description: "d", descriptionAr: "و" })
const place = { lat: 30, lng: 31 }
const building = { lat: 30.1, lng: 31.1, entrances: [door("primary", 30.2)] }

test("1. the place's own entrance wins over the primary one", () => {
  assert.deepEqual(navigationTarget(place, door("own", 30.3), building), {
    lat: 30.3, lng: 31.5, kind: "ENTRANCE", entranceId: "own", description: "d", descriptionAr: "و",
  })
})

test("2. else the building's primary entrance", () => {
  const nav = navigationTarget(place, null, building)
  assert.equal(nav.kind, "ENTRANCE")
  assert.equal(nav.entranceId, "primary")
  assert.equal(nav.lat, 30.2)
})

test("3. a place on the building's own point with no entrance is BUILDING", () => {
  assert.deepEqual(navigationTarget({ lat: 30.1, lng: 31.1 }, null, { lat: 30.1, lng: 31.1, entrances: [] }), {
    lat: 30.1, lng: 31.1, kind: "BUILDING",
  })
})

test("4. else the place's own point: no entrances, or standalone", () => {
  assert.deepEqual(navigationTarget(place, null, { lat: 30.1, lng: 31.1, entrances: [] }), { lat: 30, lng: 31, kind: "PLACE" })
  assert.deepEqual(navigationTarget(place, null, null), { lat: 30, lng: 31, kind: "PLACE" })
  assert.deepEqual(navigationTarget(place, undefined, undefined), { lat: 30, lng: 31, kind: "PLACE" })
})

test("an entrance beats the BUILDING case too", () => {
  assert.equal(navigationTarget({ lat: 30.1, lng: 31.1 }, null, { ...building, lat: 30.1, lng: 31.1 }).kind, "ENTRANCE")
})

const full = {
  lat: 30.1,
  lng: 31.1,
  entrances: [
    { ...door("side", 30.4), isPrimary: false },
    { ...door("main", 30.2), isPrimary: true },
  ],
}

test("preview: no building is the place's own point", () => {
  assert.equal(previewNavigation(place, null, null).kind, "PLACE")
  assert.equal(previewNavigation(place, undefined, "x").kind, "PLACE")
})

test("preview: the chosen entrance, else the primary one (not the first in the list)", () => {
  assert.equal(previewNavigation(place, full, "side").entranceId, "side")
  assert.equal(previewNavigation(place, full, null).entranceId, "main")
  // An id that is not in this building is ignored, like an unset one.
  assert.equal(previewNavigation(place, full, "other").entranceId, "main")
})

test("preview: building without a primary entrance falls to BUILDING or PLACE by the place's pin", () => {
  const noPrimary = { lat: 30.1, lng: 31.1, entrances: [{ ...door("side", 30.4), isPrimary: false }] }
  assert.equal(previewNavigation({ lat: 30.1, lng: 31.1 }, noPrimary, null).kind, "BUILDING")
  assert.equal(previewNavigation(place, noPrimary, null).kind, "PLACE")
})
