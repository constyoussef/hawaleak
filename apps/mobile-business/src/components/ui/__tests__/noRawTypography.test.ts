/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

const SRC = join(__dirname, '..', '..', '..')
const ROOTS = ['components', 'app'].map((d) => join(SRC, d))
// A number or a quoted family typed into a component instead of a theme token.
const RAW = /\bfontSize\s*:\s*\d|\bfontFamily\s*:\s*['"`]|\bfontWeight\s*:/

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : walk(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

describe('raw typography', () => {
  it('none under src/components or src/app (use typeScale)', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(walk)) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (RAW.test(line)) offenders.push(`${relative(SRC, file)}:${i + 1}: ${line.trim()}`)
        })
    }
    expect(offenders).toEqual([])
  })

  it('no `any` in components or screens', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(walk)) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/:\s*any\b|\bas any\b|<any>/.test(line)) offenders.push(`${relative(SRC, file)}:${i + 1}`)
        })
    }
    expect(offenders).toEqual([])
  })
})
