import assert from "node:assert/strict"
import { test } from "node:test"
import { FLOOR_CHIPS, floorFromChip, floorName, missingChips, sortFloors } from "./floors.ts"

test("chips map to level and Arabic label", () => {
  assert.deepEqual(FLOOR_CHIPS.map((c) => c.key), ["B1", "G", "1", "2", "3", "4", "5"])
  assert.deepEqual(floorFromChip("B1"), { level: -1, label: "Basement", labelAr: "بدروم" })
  assert.deepEqual(floorFromChip("G"), { level: 0, label: "Ground", labelAr: "أرضي" })
  assert.deepEqual(floorFromChip("1"), { level: 1, label: "First", labelAr: "الأول" })
  assert.deepEqual(floorFromChip("5"), { level: 5, label: "Fifth", labelAr: "الخامس" })
  assert.equal(floorFromChip("9"), null)
})

test("levels are unique and inside the API's -5..60 range", () => {
  const levels = FLOOR_CHIPS.map((c) => c.level)
  assert.equal(new Set(levels).size, levels.length)
  for (const l of levels) assert.ok(l >= -5 && l <= 60)
})

test("chips already added are not offered again", () => {
  const have = [{ level: 0, labelAr: "أرضي" }, { level: 2, labelAr: "الثاني" }]
  assert.deepEqual(missingChips(have).map((c) => c.key), ["B1", "1", "3", "4", "5"])
  // Same level with another Arabic label is a different floor (the API's unique key).
  assert.ok(missingChips([{ level: 0, labelAr: "الدور الأرضي" }]).some((c) => c.key === "G"))
})

test("floors sort from the basement up without changing the input", () => {
  const input = [{ level: 2 }, { level: -1 }, { level: 0 }]
  assert.deepEqual(sortFloors(input).map((f) => f.level), [-1, 0, 2])
  assert.deepEqual(input.map((f) => f.level), [2, -1, 0])
})

test("floorName prefers the locale, then the other language, then the fallback", () => {
  const fb = (n) => `L${n}`
  assert.equal(floorName({ level: 1, label: "First", labelAr: "الأول" }, "ar", fb), "الأول")
  assert.equal(floorName({ level: 1, label: "First", labelAr: "الأول" }, "en", fb), "First")
  assert.equal(floorName({ level: 1, label: "", labelAr: "الأول" }, "en", fb), "الأول")
  assert.equal(floorName({ level: 7, label: "", labelAr: "" }, "ar", fb), "L7")
})
