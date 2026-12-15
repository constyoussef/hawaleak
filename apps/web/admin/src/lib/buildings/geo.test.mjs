import assert from "node:assert/strict"
import { test } from "node:test"
import { FAR_FROM_BUILDING_M, distanceM, formatDistance, isFarFromBuilding } from "./geo.ts"

test("distance: same point is 0 and 0.0001 degrees of latitude is about 11 m", () => {
  assert.equal(distanceM({ lat: 30.7, lng: 31.8 }, { lat: 30.7, lng: 31.8 }), 0)
  const d = distanceM({ lat: 30.7, lng: 31.8 }, { lat: 30.7001, lng: 31.8 })
  assert.ok(d > 11 && d < 11.3, String(d))
})

test("a degree of longitude shrinks with latitude", () => {
  const equator = distanceM({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })
  const faqous = distanceM({ lat: 30.7, lng: 0 }, { lat: 30.7, lng: 1 })
  assert.ok(faqous < equator * 0.87 && faqous > equator * 0.85)
})

test("the hint threshold is strictly over 30 m", () => {
  assert.equal(FAR_FROM_BUILDING_M, 30)
  assert.equal(isFarFromBuilding(30), false)
  assert.equal(isFarFromBuilding(30.1), true)
  assert.equal(isFarFromBuilding(0), false)
  // About 33 m north is over it, about 22 m is not.
  assert.equal(isFarFromBuilding(distanceM({ lat: 30, lng: 31 }, { lat: 30.0003, lng: 31 })), true)
  assert.equal(isFarFromBuilding(distanceM({ lat: 30, lng: 31 }, { lat: 30.0002, lng: 31 })), false)
})

test("formatDistance switches to km from 1000 m", () => {
  assert.deepEqual(formatDistance(12.4), { unit: "m", value: 12 })
  assert.deepEqual(formatDistance(999.4), { unit: "m", value: 999 })
  assert.deepEqual(formatDistance(1340), { unit: "km", value: 1.3 })
})
