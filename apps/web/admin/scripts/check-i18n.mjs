// Fails when en.json and ar.json don't have the same keys (rule: every key in both languages).
import { readFileSync } from "node:fs"

const load = (l) => JSON.parse(readFileSync(new URL(`../src/messages/${l}.json`, import.meta.url), "utf8"))
const keys = (o, p = "") =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]))

const en = new Set(keys(load("en")))
const ar = new Set(keys(load("ar")))
const missingAr = [...en].filter((k) => !ar.has(k))
const missingEn = [...ar].filter((k) => !en.has(k))
for (const k of missingAr) console.error(`missing in ar.json: ${k}`)
for (const k of missingEn) console.error(`missing in en.json: ${k}`)
if (missingAr.length || missingEn.length) process.exit(1)
console.log(`i18n ok: ${en.size} keys in both`)
