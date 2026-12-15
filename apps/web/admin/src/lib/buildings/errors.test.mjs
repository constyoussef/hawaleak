import assert from "node:assert/strict"
import { test } from "node:test"
import { LINK_ERRORS, linkErrorField } from "./errors.ts"

test("each 400 link code maps to the form field it belongs to", () => {
  assert.equal(linkErrorField("FLOOR_NOT_IN_BUILDING"), "floorId")
  assert.equal(linkErrorField("UNIT_NOT_IN_BUILDING"), "unitId")
  assert.equal(linkErrorField("UNIT_FLOOR_MISMATCH"), "unitId")
  assert.equal(linkErrorField("ENTRANCE_NOT_IN_BUILDING"), "entranceId")
  assert.equal(linkErrorField("BUILDING_AREA_MISMATCH"), "buildingId")
  assert.equal(linkErrorField("BUILDING_ARCHIVED"), "buildingId")
  assert.equal(linkErrorField("BUILDING_NOT_FOUND"), "buildingId")
  assert.equal(linkErrorField("LINK_REQUIRES_BUILDING"), "buildingId")
  assert.equal(Object.keys(LINK_ERRORS).length, 8)
})

test("other codes and missing codes are not link errors", () => {
  assert.equal(linkErrorField("SOMETHING_ELSE"), null)
  assert.equal(linkErrorField(null), null)
  assert.equal(linkErrorField(undefined), null)
})
