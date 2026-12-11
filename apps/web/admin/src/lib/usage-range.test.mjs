// Run with `pnpm --filter @hawaleak/admin test` (Node's built-in runner; no new dependency).
import assert from "node:assert/strict"
import { test } from "node:test"
import { cairoToday, parsePreset, rangeFor, shiftDay } from "./usage-range.ts"

test("parsePreset accepts 7, 30, 90 and falls back to 30", () => {
  assert.equal(parsePreset("7"), 7)
  assert.equal(parsePreset("90"), 90)
  for (const bad of [undefined, "", "5", "abc", "400", "-7"]) assert.equal(parsePreset(bad), 30)
})

test("cairoToday uses the Cairo calendar day, not UTC", () => {
  // 22:30 UTC on 1 Jun is already 2 Jun in Cairo (UTC+3 in summer).
  assert.equal(cairoToday(new Date("2026-06-01T22:30:00Z")), "2026-06-02")
  assert.equal(cairoToday(new Date("2026-06-01T10:00:00Z")), "2026-06-01")
})

test("rangeFor covers exactly N days ending today", () => {
  const now = new Date("2026-12-11T09:00:00Z")
  assert.deepEqual(rangeFor(7, now), { from: "2026-12-05", to: "2026-12-11" })
  assert.deepEqual(rangeFor(30, now), { from: "2026-11-12", to: "2026-12-11" })
  const r = rangeFor(90, now)
  assert.equal((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 + 1, 90)
})

test("shiftDay crosses month and year ends", () => {
  assert.equal(shiftDay("2027-01-01", -1), "2026-12-31")
  assert.equal(shiftDay("2026-02-28", 1), "2026-03-01")
})
