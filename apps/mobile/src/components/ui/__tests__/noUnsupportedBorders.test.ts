/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

const SRC = join(__dirname, '..', '..', '..')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : walk(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

describe('borders React Native can draw', () => {
  it('a dashed or dotted border is uniform (a one-sided dashed border logs "Unsupported dashed / dotted border style")', () => {
    const offenders: string[] = []
    for (const file of ['components', 'app'].flatMap((d) => walk(join(SRC, d)))) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/borderStyle:\s*'(dashed|dotted)'/.test(line) && /border(Top|Bottom|Start|End|Left|Right)(Width|Color)/.test(line))
            offenders.push(`${relative(SRC, file)}:${i + 1}`)
        })
    }
    expect(offenders).toEqual([])
  })
})
