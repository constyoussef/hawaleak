import assert from "node:assert/strict"
import { test } from "node:test"
import { asciiNumber, parseNumber, parsePoint, splitPoint } from "./point.ts"

test("Arabic-Indic digits and the decimal mark become plain numbers", () => {
  assert.equal(asciiNumber("٣٠٫٧٢٨٣"), "30.7283")
  assert.equal(parseNumber("٣١٫٧٩٧"), 31.797)
  assert.equal(parseNumber("30.5"), 30.5)
  assert.equal(parseNumber("-٥"), -5)
  assert.equal(asciiNumber("۳۰.۵"), "30.5")
})

test("blank or junk is NaN", () => {
  for (const bad of ["", "  ", "abc", "1,2"]) assert.ok(Number.isNaN(parseNumber(bad)), bad)
})

test("a pasted pair splits into lat and lng", () => {
  assert.deepEqual(splitPoint("30.7283, 31.797"), { lat: "30.7283", lng: "31.797" })
  assert.deepEqual(splitPoint("٣٠٫٧٢٨٣، ٣١٫٧٩٧"), { lat: "30.7283", lng: "31.797" })
  assert.equal(splitPoint("30.7283"), null)
})

test("parsePoint needs both numbers inside their ranges", () => {
  assert.deepEqual(parsePoint("٣٠٫٧", "31.8"), { lat: 30.7, lng: 31.8 })
  assert.equal(parsePoint("", "31.8"), null)
  assert.equal(parsePoint("91", "31.8"), null)
  assert.equal(parsePoint("30", "181"), null)
  assert.deepEqual(parsePoint("-90", "-180"), { lat: -90, lng: -180 })
})
