import { createElement, type ReactElement } from 'react'
import { isPluralEntry } from './core'
import { LOCALE_CODES, type LocaleCode } from './locales'
import { I18nProvider } from './react'
import { PLURAL_CATEGORIES } from './plural'
import type { CatalogueTree } from './types'

/** Test helpers. Import from `@hawaleak/i18n/testing`; never from app code. */

/** Wrap `ui` so hooks answer `locale`: `render(inLocale('en', <Screen />))`. */
export function inLocale(locale: LocaleCode, ui: ReactElement): ReactElement {
  return createElement(I18nProvider, { locale }, ui)
}

/** Run `body` once per locale: `eachLocale((locale) => { ... })`. */
export function eachLocale(body: (locale: LocaleCode) => void): void {
  for (const locale of LOCALE_CODES) body(locale)
}

export function placeholdersIn(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()
}

type Leaf = string | Readonly<Record<string, string>>

function leaves(tree: CatalogueTree, prefix = ''): Map<string, Leaf> {
  const out = new Map<string, Leaf>()
  for (const name of Object.keys(tree)) {
    const key = prefix ? `${prefix}.${name}` : name
    const value = tree[name]
    if (typeof value === 'string' || isPluralEntry(value)) out.set(key, value as Leaf)
    else for (const [k, v] of leaves(value, key)) out.set(k, v)
  }
  return out
}

function placeholdersOfLeaf(leaf: Leaf): string[] {
  const texts = typeof leaf === 'string' ? [leaf] : Object.values(leaf)
  const all = new Set(texts.flatMap(placeholdersIn))
  if (typeof leaf !== 'string') all.delete('count')
  return [...all].sort()
}

/**
 * Runtime twin of the compile-time check, so a `// @ts-expect-error` cannot
 * hide a gap. Returns the list of problems (empty when the translation
 * matches the Arabic source in keys, placeholders and plural forms).
 */
export function parityProblems(
  source: CatalogueTree,
  translation: CatalogueTree,
  locale: LocaleCode,
): string[] {
  const problems: string[] = []
  const a = leaves(source)
  const b = leaves(translation)
  for (const key of a.keys()) if (!b.has(key)) problems.push(`missing key: ${key}`)
  for (const key of b.keys()) if (!a.has(key)) problems.push(`extra key: ${key}`)
  const wanted = [...PLURAL_CATEGORIES[locale]].sort()
  for (const [key, from] of a) {
    const to = b.get(key)
    if (to === undefined) continue
    if ((typeof from === 'string') !== (typeof to === 'string')) {
      problems.push(`kind differs (string vs plural): ${key}`)
      continue
    }
    if (typeof to !== 'string') {
      const forms = Object.keys(to).sort()
      if (forms.join() !== wanted.join()) problems.push(`plural forms of ${key}: ${forms.join('/')} (need ${wanted.join('/')})`)
    }
    if (placeholdersOfLeaf(from).join() !== placeholdersOfLeaf(to).join()) {
      problems.push(`placeholders differ: ${key}`)
    }
  }
  return problems
}

/** Throws with every problem listed. */
export function assertParity(
  source: CatalogueTree,
  translation: CatalogueTree,
  locale: LocaleCode,
): void {
  const problems = parityProblems(source, translation, locale)
  if (problems.length > 0) throw new Error(`catalogue parity (${locale}):\n- ${problems.join('\n- ')}`)
}

/** Every plural entry of the Arabic source must carry all six forms. */
export function sourcePluralProblems(source: CatalogueTree): string[] {
  const wanted = [...PLURAL_CATEGORIES.ar].sort().join()
  const problems: string[] = []
  for (const [key, leaf] of leaves(source)) {
    if (typeof leaf !== 'string' && Object.keys(leaf).sort().join() !== wanted) {
      problems.push(`Arabic plural ${key} needs ${wanted}`)
    }
  }
  return problems
}

/**
 * Pseudo-locale: wraps every string in brackets and pads it by about 40 percent,
 * keeping placeholders, to expose truncation and un-migrated strings.
 */
export function pseudoLocalise(tree: CatalogueTree): CatalogueTree {
  const pad = (text: string) => `[${text}${'~'.repeat(Math.ceil(text.replace(/\{\w+\}/g, '').length * 0.4))}]`
  const walk = (node: CatalogueTree): CatalogueTree => {
    const out: Record<string, string | Record<string, string> | CatalogueTree> = {}
    for (const name of Object.keys(node)) {
      const value = node[name]
      if (typeof value === 'string') out[name] = pad(value)
      else if (isPluralEntry(value)) {
        out[name] = Object.fromEntries(Object.entries(value).map(([form, text]) => [form, pad(text as string)]))
      } else out[name] = walk(value)
    }
    return out
  }
  return walk(tree)
}
