/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

const SRC = join(__dirname, '..', '..', '..')
const ROOTS = ['components', 'app'].map((d) => join(SRC, d))
const LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : walk(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

const RAW_TYPE = /\b(fontSize|fontFamily|lineHeight|fontWeight)\s*:/

describe('raw typography', () => {
  it('none under src/components or src/app (use typeStyle variants)', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(walk)) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (RAW_TYPE.test(line)) offenders.push(`${relative(SRC, file)}:${i + 1}: ${line.trim()}`)
        })
    }
    expect(offenders).toEqual([])
  })
})

describe('no any', () => {
  it('none under src/components or src/app', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(walk)) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/(:|\bas|<)\s*any\b/.test(line)) offenders.push(`${relative(SRC, file)}:${i + 1}: ${line.trim()}`)
        })
    }
    expect(offenders).toEqual([])
  })
})

describe('colour literals', () => {
  it('none under src/components or src/app (use tokens)', () => {
    const offenders: string[] = []
    for (const file of ROOTS.flatMap(walk)) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (LITERAL.test(line)) offenders.push(`${relative(SRC, file)}:${i + 1}: ${line.trim()}`)
        })
    }
    expect(offenders).toEqual([])
  })
})
