import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  countArabicLines,
  countPhysicalDirection,
  ratchetProblems,
  scanArabic,
  scanPhysicalDirection,
  stripComments,
} from './guards'

describe('stripComments', () => {
  it('drops comments but keeps strings that contain comment-like text', () => {
    const src = "const a = 'http://x' // تعليق\n/* عربي\n */ const b = 1"
    expect(stripComments(src)).toBe("const a = 'http://x' \n\n const b = 1")
  })
})

describe('countArabicLines', () => {
  it('counts string literals, not comments', () => {
    expect(countArabicLines("const a = 'مرحبا'\n// عربي\nconst b = `x ${1} حواليك`\n")).toBe(2)
    expect(countArabicLines('const a = 1')).toBe(0)
  })
})

describe('countPhysicalDirection', () => {
  it.each([
    'marginLeft: 8',
    'paddingRight: 4',
    'borderLeftWidth: 1',
    'borderTopRightRadius: 4',
    "textAlign: 'right'",
    "flexDirection: 'row-reverse'",
    'style={{ left: 0 }}',
    '  right: 12,',
  ])('flags %s', (line) => expect(countPhysicalDirection(line)).toBe(1))

  it.each([
    'marginStart: 8',
    'paddingEnd: 4',
    "textAlign: 'center'",
    "alignSelf: 'flex-start'",
    'const bleft = 1',
    'start: 0',
    '// marginLeft in a comment',
    'insetInlineStart: 0',
  ])('ignores %s', (line) => expect(countPhysicalDirection(line)).toBe(0))
})

describe('scan and ratchet', () => {
  const root = mkdtempSync(join(tmpdir(), 'i18n-guard-'))
  mkdirSync(join(root, 'screens'))
  mkdirSync(join(root, 'i18n'))
  mkdirSync(join(root, 'screens', '__tests__'))
  writeFileSync(join(root, 'screens', 'A.tsx'), "const t = 'نص'\nconst u = 'آخر'\n")
  writeFileSync(join(root, 'screens', 'B.tsx'), 'const x = { marginLeft: 1 }\n')
  writeFileSync(join(root, 'i18n', 'account.ts'), "export const ar = 'نص'\n")
  writeFileSync(join(root, 'screens', '__tests__', 'A.test.tsx'), "it('نص', () => {})\n")

  it('scans product code only', () => {
    expect(scanArabic({ root })).toEqual({ 'screens/A.tsx': 2 })
    expect(scanPhysicalDirection({ root })).toEqual({ 'screens/B.tsx': 1 })
  })

  it('only lets the allow-list shrink', () => {
    expect(ratchetProblems({ 'a.ts': 2 }, { 'a.ts': 2 }, 'x')).toEqual([])
    expect(ratchetProblems({ 'a.ts': 3 }, { 'a.ts': 2 }, 'x')).toHaveLength(1)
    expect(ratchetProblems({ 'new.ts': 1 }, {}, 'x')).toHaveLength(1)
    expect(ratchetProblems({ 'a.ts': 1 }, { 'a.ts': 2 }, 'x')).toHaveLength(1)
    expect(ratchetProblems({}, { 'a.ts': 2 }, 'x')).toHaveLength(1)
  })
})
