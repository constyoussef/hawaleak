import assert from "node:assert/strict"
import { test } from "node:test"
import { FLOOR_CHIPS, customFloor, floorFromChip, floorName, formatFloorAr, missingChips, sortFloors } from "./floors.ts"

test("chips map to level and Arabic label", () => {
  assert.deepEqual(FLOOR_CHIPS.map((c) => c.key), ["B1", "G", "M", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"])
  assert.deepEqual(floorFromChip("B1"), { level: -1, label: "Basement", labelAr: "بدروم" })
  assert.deepEqual(floorFromChip("G"), { level: 0, label: "Ground", labelAr: "أرضي" })
  assert.deepEqual(floorFromChip("1"), { level: 1, label: "First", labelAr: "الأول" })
  assert.deepEqual(floorFromChip("5"), { level: 5, label: "Fifth", labelAr: "الخامس" })
  assert.deepEqual(floorFromChip("M"), { level: 0, label: "Mezzanine", labelAr: "ميزانين" })
  assert.deepEqual(floorFromChip("10"), { level: 10, label: "Tenth", labelAr: "العاشر" })
  assert.equal(floorFromChip("11"), null)
})

test("(level, Arabic label) pairs are unique and inside the API's -5..60 range", () => {
  const pairs = FLOOR_CHIPS.map((c) => `${c.level}|${c.labelAr}`)
  assert.equal(new Set(pairs).size, pairs.length)
  for (const c of FLOOR_CHIPS) assert.ok(c.level >= -5 && c.level <= 60)
  // The mezzanine sits at ground level but is a different floor.
  assert.equal(FLOOR_CHIPS.filter((c) => c.level === 0).length, 2)
})

test("custom floors need a label and a whole level in range", () => {
  assert.deepEqual(customFloor("  روف ", "12"), { level: 12, label: "", labelAr: "روف" })
  assert.deepEqual(customFloor("بدروم تاني", "-2"), { level: -2, label: "", labelAr: "بدروم تاني" })
  assert.deepEqual(customFloor("الدور ١٢", "١٢"), { level: 12, label: "", labelAr: "الدور ١٢" })
  assert.equal(customFloor("", "3"), null)
  assert.equal(customFloor("x", ""), null)
  assert.equal(customFloor("x", "1.5"), null)
  assert.equal(customFloor("x", "61"), null)
  assert.equal(customFloor("x", "-6"), null)
})

test("chips already added are not offered again", () => {
  const have = [{ level: 0, labelAr: "أرضي" }, { level: 2, labelAr: "الثاني" }]
  assert.deepEqual(missingChips(have).map((c) => c.key), ["B1", "M", "1", "3", "4", "5", "6", "7", "8", "9", "10"])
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

test("formatFloorAr: own label first, then the level's name", () => {
  assert.equal(formatFloorAr({ level: 3, labelAr: "روف" }), "روف")
  assert.equal(formatFloorAr({ level: 0, labelAr: "ميزانين" }), "ميزانين")
  assert.equal(formatFloorAr({ level: 0, labelAr: "" }), "الدور الأرضي")
  assert.equal(formatFloorAr({ level: 0 }), "الدور الأرضي")
  assert.equal(formatFloorAr({ level: -1, labelAr: "  " }), "البدروم")
  assert.equal(formatFloorAr({ level: -2 }), "البدروم التاني")
  assert.equal(formatFloorAr({ level: 1 }), "الدور الأول")
  assert.equal(formatFloorAr({ level: 2 }), "الدور التاني")
  assert.equal(formatFloorAr({ level: 10 }), "الدور العاشر")
  assert.equal(formatFloorAr({ level: 11 }), "الدور ١١")
  assert.equal(formatFloorAr({ level: 25 }), "الدور ٢٥")
  assert.equal(formatFloorAr({ level: -3 }), "البدروم ٣")
})
