import test from "node:test"
import assert from "node:assert/strict"
import { formatDate } from "../dist/index.js"

test("formatDate uses Western digits and Gregorian calendar in Arabic and English", () => {
  const sample = new Date(Date.UTC(2026, 11, 15, 12, 0, 0))
  const ar = formatDate(sample, "ar")
  const en = formatDate(sample, "en")

  assert.match(ar, /[0-9]/)
  assert.doesNotMatch(ar, /[\u0660-\u0669]/)
  assert.match(ar, /2026/)

  assert.match(en, /15/)
  assert.match(en, /2026/)
})
