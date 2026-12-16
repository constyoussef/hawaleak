import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/**
 * Source-scanning guards (ADR-061 #9). Node only: import from
 * `@hawaleak/i18n/guards` inside Jest, never from app code.
 *
 * Both guards are ratchets: the allow-list records how many hits each file
 * has today. A file may not get worse, a new file may not appear, and when a
 * file gets better the test fails until the list is lowered, so it only shrinks.
 */

const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/

/** Style props that are tied to the left or right edge instead of start/end. */
const PHYSICAL: readonly RegExp[] = [
  /\b(margin|padding)(Left|Right)\b/,
  /\bborder(Left|Right)(Width|Color)?\b/,
  /\bborder(Top|Bottom)(Left|Right)Radius\b/,
  /(^|[\s{,(])(left|right)\s*:/,
  /\btextAlign\s*:\s*['"](left|right)['"]/,
  /\bflexDirection\s*:\s*['"]row-reverse['"]/,
]

/** Remove comments (line and block) so prose in them does not count. Strings are kept. */
export function stripComments(source: string): string {
  let out = ''
  let i = 0
  let quote: string | null = null
  while (i < source.length) {
    const c = source[i]
    const next = source[i + 1]
    if (quote) {
      out += c
      if (c === '\\') {
        out += next ?? ''
        i += 2
        continue
      }
      if (c === quote) quote = null
      i++
    } else if (c === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i++
    } else if (c === '/' && next === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n'
        i++
      }
      i += 2
    } else {
      if (c === '"' || c === "'" || c === '`') quote = c
      out += c
      i++
    }
  }
  return out
}

/** Lines that contain an Arabic character outside comments. */
export function countArabicLines(source: string): number {
  return stripComments(source)
    .split('\n')
    .filter((line) => ARABIC.test(line)).length
}

/** Lines that use a physical left/right style prop outside comments. */
export function countPhysicalDirection(source: string): number {
  return stripComments(source)
    .split('\n')
    .filter((line) => PHYSICAL.some((re) => re.test(line))).length
}

export interface ScanOptions {
  /** Directory to scan, absolute (usually `<app>/src`). */
  readonly root: string
  /** Files outside the product code: tests, fixtures, the catalogues themselves. */
  readonly ignore?: (relativePath: string) => boolean
}

const SOURCE_FILE = /\.(ts|tsx)$/

const DEFAULT_IGNORE = (path: string): boolean =>
  /(^|\/)(__tests__|__mocks__|__fixtures__|fixtures|i18n)\//.test(path) ||
  /\.(test|spec)\.(ts|tsx)$/.test(path) ||
  /\.d\.ts$/.test(path)

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (SOURCE_FILE.test(name)) out.push(full)
  }
}

/** Hits per file (posix relative paths), only files with at least one hit. */
export function scan(
  options: ScanOptions,
  count: (source: string) => number,
): Record<string, number> {
  const files: string[] = []
  walk(options.root, files)
  const ignore = options.ignore ?? DEFAULT_IGNORE
  const result: Record<string, number> = {}
  for (const file of files.sort()) {
    const rel = relative(options.root, file).split(sep).join('/')
    if (ignore(rel)) continue
    const n = count(readFileSync(file, 'utf8'))
    if (n > 0) result[rel] = n
  }
  return result
}

export const scanArabic = (options: ScanOptions) => scan(options, countArabicLines)
export const scanPhysicalDirection = (options: ScanOptions) => scan(options, countPhysicalDirection)

export type Allowlist = Readonly<Record<string, number>>

/** Problems comparing today's scan to the allow-list; empty when the ratchet holds. */
export function ratchetProblems(current: Allowlist, allowed: Allowlist, what: string): string[] {
  const problems: string[] = []
  for (const [file, n] of Object.entries(current)) {
    const limit = allowed[file]
    if (limit === undefined) problems.push(`${file}: ${n} new ${what} (file is not on the allow-list)`)
    else if (n > limit) problems.push(`${file}: ${n} ${what}, allow-list says ${limit}`)
    else if (n < limit) problems.push(`${file}: improved to ${n} (was ${limit}); lower the allow-list`)
  }
  for (const file of Object.keys(allowed)) {
    if (!(file in current)) problems.push(`${file}: now clean (or gone); remove it from the allow-list`)
  }
  return problems
}

/**
 * Read the allow-list file, or rewrite it from the scan when
 * `UPDATE_I18N_ALLOWLIST=1` (use after migrating a file; it can only shrink in review).
 */
export function loadOrUpdateAllowlist(path: string, current: Allowlist): Allowlist {
  if (process.env.UPDATE_I18N_ALLOWLIST === '1') {
    writeFileSync(path, `${JSON.stringify(current, null, 2)}\n`)
    return current
  }
  if (!existsSync(path)) throw new Error(`Missing allow-list ${path}; run once with UPDATE_I18N_ALLOWLIST=1`)
  return JSON.parse(readFileSync(path, 'utf8')) as Allowlist
}
