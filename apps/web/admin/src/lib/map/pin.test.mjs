import assert from "node:assert/strict"
import { test } from "node:test"
import { AREA_ZOOM, CONFIRM_MOVE_M, DEFAULT_CENTER, POINT_ZOOM, boundsOf, circleRing, initialView, needsMoveConfirm, pointKey, roundCoord } from "./pin.ts"
import { distanceM, movedMetres } from "../buildings/geo.ts"

const A = { lat: 30.7283, lng: 31.797 }

test("moved: null without a saved point or a pin, else the distance", () => {
  assert.equal(movedMetres(null, A), null)
  assert.equal(movedMetres(A, null), null)
  assert.equal(movedMetres(A, A), 0)
  const m = movedMetres(A, { lat: A.lat + 0.001, lng: A.lng })
  assert.ok(m > 110 && m < 112, String(m))
})

test("confirm: only strictly more than 200 m", () => {
  assert.equal(CONFIRM_MOVE_M, 200)
  assert.equal(needsMoveConfirm(null), false)
  assert.equal(needsMoveConfirm(200), false)
  assert.equal(needsMoveConfirm(200.5), true)
})

test("initial view: point at zoom 18, else area centre, else the default", () => {
  assert.deepEqual(initialView(A, { lat: 1, lng: 1 }), { center: A, zoom: POINT_ZOOM })
  assert.deepEqual(initialView(null, { lat: 1, lng: 2 }), { center: { lat: 1, lng: 2 }, zoom: AREA_ZOOM })
  assert.deepEqual(initialView(null, null), { center: DEFAULT_CENTER, zoom: AREA_ZOOM })
})

test("bounds: west, south, east, north; null for no points", () => {
  assert.equal(boundsOf([]), null)
  assert.deepEqual(boundsOf([{ lat: 1, lng: 5 }, { lat: 3, lng: 2 }]), [2, 1, 5, 3])
})

test("pointKey and roundCoord", () => {
  assert.equal(pointKey(null), "")
  assert.equal(pointKey(A), "30.72830,31.79700")
  assert.equal(roundCoord(30.12345678), 30.123457)
})

test("circle ring is closed and every point is about the radius away", () => {
  const ring = circleRing(A, 100)
  assert.deepEqual(ring[0], ring[ring.length - 1])
  for (const [lng, lat] of ring) {
    const d = distanceM(A, { lat, lng })
    assert.ok(d > 99 && d < 101, String(d))
  }
})
