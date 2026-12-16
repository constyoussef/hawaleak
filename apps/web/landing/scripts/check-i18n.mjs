// Fails when en.json and ar.json differ on keys, array lengths, or {placeholders}.
import { readFileSync } from "node:fs"

const load = (l) =>
  JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8"))

const flatten = (o, p = "") => {
  const out = new Map()
  if (Array.isArray(o)) {
    o.forEach((item, idx) => {
      const key = `${p}[${idx}]`
      if (item && typeof item === "object") {
        for (const [ck, cv] of flatten(item, key)) out.set(ck, cv)
      } else if (typeof item === "string") {
        out.set(key, item)
      }
    })
    return out
  }
  for (const [k, v] of Object.entries(o)) {
    const key = p ? `${p}.${k}` : k
    if (v && typeof v === "object") {
      for (const [ck, cv] of flatten(v, key)) out.set(ck, cv)
    } else if (typeof v === "string") {
      out.set(key, v)
    }
  }
  return out
}

const placeholders = (text) => {
  const names = new Set()
  let depth = 0
  let buf = ""
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === "'" && (text[i + 1] === "{" || text[i + 1] === "}" || text[i + 1] === "'")) {
      i++
      continue
    }
    if (ch === "{") {
      if (depth === 0) buf = ""
      depth++
    } else if (ch === "}") {
      depth--
      if (depth === 0) {
        const name = buf.split(",")[0].trim()
        if (name) names.add(name)
      }
    } else if (depth === 1) {
      buf += ch
    }
  }
  return [...names].sort()
}

const en = flatten(load("en"))
const ar = flatten(load("ar"))

let failed = false
for (const k of en.keys()) {
  if (!ar.has(k)) {
    console.error(`missing in ar.json: ${k}`)
    failed = true
  }
}
for (const k of ar.keys()) {
  if (!en.has(k)) {
    console.error(`missing in en.json: ${k}`)
    failed = true
  }
}
for (const [k, enVal] of en.entries()) {
  if (!ar.has(k)) continue
  const enPh = placeholders(enVal)
  const arPh = placeholders(ar.get(k))
  if (enPh.join(",") !== arPh.join(",")) {
    console.error(`placeholder mismatch at ${k}: en=[${enPh.join(",")}] ar=[${arPh.join(",")}]`)
    failed = true
  }
}

if (failed) process.exit(1)
console.log(`i18n ok: ${en.size} entries and placeholders match`)
