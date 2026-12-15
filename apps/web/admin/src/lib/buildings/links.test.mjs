import assert from "node:assert/strict"
import { test } from "node:test"
import { NO_LINK, chooseBuilding, chooseFloor, chooseUnit, linkPayload } from "./links.ts"

const floors = [
  { id: "f1", units: [{ id: "u1" }, { id: "u2" }] },
  { id: "f2", units: [{ id: "u3" }] },
  { id: "f3", units: [] },
]

test("a new building clears floor, unit, entrance and the point choice", () => {
  const next = chooseBuilding("b2")
  assert.deepEqual(next, { buildingId: "b2", floorId: null, unitId: null, entranceId: null, useBuildingPoint: false })
  assert.deepEqual(chooseBuilding(null), NO_LINK)
})

test("a floor change keeps a unit that is on it and drops one that is not", () => {
  const link = { ...NO_LINK, buildingId: "b", floorId: "f1", unitId: "u1", entranceId: "e1" }
  assert.deepEqual(chooseFloor(link, floors, "f1"), link)
  assert.deepEqual(chooseFloor(link, floors, "f2"), { ...link, floorId: "f2", unitId: null })
  assert.deepEqual(chooseFloor(link, floors, null), { ...link, floorId: null, unitId: null })
})

test("a unit sets its floor; clearing it leaves the floor", () => {
  const link = { ...NO_LINK, buildingId: "b", floorId: "f1" }
  assert.deepEqual(chooseUnit(link, floors, "u3"), { ...link, unitId: "u3", floorId: "f2" })
  assert.deepEqual(chooseUnit({ ...link, unitId: "u1" }, floors, null), { ...link, unitId: null })
})

test("no change and no point choice sends nothing", () => {
  const initial = { buildingId: "b", floorId: "f1", unitId: null, entranceId: null }
  assert.deepEqual(linkPayload(initial, { ...initial, useBuildingPoint: false }), {})
  assert.deepEqual(linkPayload(NO_LINK, NO_LINK), {})
})

test("removing from the building sends buildingId null alone", () => {
  const initial = { buildingId: "b", floorId: "f1", unitId: "u1", entranceId: "e1" }
  assert.deepEqual(linkPayload(initial, NO_LINK), { buildingId: null })
  // The point choice means nothing without a building.
  assert.deepEqual(linkPayload(initial, { ...NO_LINK, useBuildingPoint: true }), { buildingId: null })
})

test("a change sends all four links, nulls included", () => {
  assert.deepEqual(linkPayload(NO_LINK, { ...NO_LINK, buildingId: "b", floorId: "f1" }), {
    buildingId: "b",
    floorId: "f1",
    unitId: null,
    entranceId: null,
  })
})

test("useBuildingPoint is sent only when on, even if nothing else changed", () => {
  const initial = { buildingId: "b", floorId: null, unitId: null, entranceId: null }
  assert.deepEqual(linkPayload(initial, { ...initial, useBuildingPoint: true }), {
    buildingId: "b",
    floorId: null,
    unitId: null,
    entranceId: null,
    useBuildingPoint: true,
  })
  assert.ok(!("useBuildingPoint" in linkPayload(NO_LINK, { ...NO_LINK, buildingId: "b" })))
})
