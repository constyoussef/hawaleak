/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

const SRC = join(__dirname, '..', '..', '..')
const ROOTS = ['components', 'app'].map((d) => join(SRC, d))
/** The one place allowed to wrap React Native's Text. */
const TEXT_PRIMITIVE = join(SRC, 'components', 'ui', 'Text.tsx')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : walk(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

const files = ROOTS.flatMap(walk)

describe('typography goes through the type scale', () => {
  it('no raw fontSize under src/components or src/app', () => {
    const offenders = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => (/\bfontSize\s*:/.test(line) ? [`${relative(SRC, file)}:${i + 1}`] : [])),
    )
    expect(offenders).toEqual([])
  })

  it("no Text imported from 'react-native' outside the Text primitive", () => {
    const offenders = files.filter((file) => {
      if (file === TEXT_PRIMITIVE) return false
      const imports = readFileSync(file, 'utf8').match(/import\s*\{([^}]*)\}\s*from\s*'react-native'/g) ?? []
      return imports.some((imp) => /[{,\s]Text[,\s}]/.test(imp))
    })
    expect(offenders.map((f) => relative(SRC, f))).toEqual([])
  })
})
