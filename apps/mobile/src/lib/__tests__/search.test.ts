import type { PublicPlace } from '@hawaleak/types'
import type { PublicDoctor } from '@hawaleak/types'
import { groupSearchResults, withDoctorsSection } from '../search'

const p = (id: string, match?: PublicPlace['match']) =>
  ({ id, match }) as PublicPlace

describe('groupSearchResults', () => {
  it('groups offering matches apart from name/category/district', () => {
    const s = groupSearchResults([
      p('a', 'name'),
      p('b', 'category'),
      p('c', 'district'),
      p('d', 'offering'),
    ])
    expect(s.map((x) => x.key)).toEqual(['places', 'offerings'])
    expect(s[0].data.map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(s[1].data.map((x) => x.id)).toEqual(['d'])
  })
  it('omits empty sections', () => {
    expect(groupSearchResults([])).toEqual([])
    expect(groupSearchResults([p('a', 'name')]).map((x) => x.key)).toEqual(['places'])
    expect(groupSearchResults([p('a', 'offering')]).map((x) => x.key)).toEqual(['offerings'])
  })
  it('preserves server order within a section', () => {
    const s = groupSearchResults([p('z', 'name'), p('y', 'offering'), p('x', 'name'), p('w', 'offering')])
    expect(s[0].data.map((x) => x.id)).toEqual(['z', 'x'])
    expect(s[1].data.map((x) => x.id)).toEqual(['y', 'w'])
  })
})

describe('withDoctorsSection', () => {
  const d = (id: string) => ({ id }) as PublicDoctor
  const sections = groupSearchResults([p('a', 'name'), p('b', 'offering')])

  it('slots doctors between places and offerings', () => {
    const out = withDoctorsSection(sections, [d('x')], 1)
    expect(out.map((x) => x.key)).toEqual(['places', 'doctors', 'offerings'])
    expect(out[1]).toMatchObject({ more: false })
  })
  it('appends when there are no offerings, and shows alone when no places', () => {
    expect(withDoctorsSection(groupSearchResults([p('a', 'name')]), [d('x')], 1).map((x) => x.key)).toEqual([
      'places',
      'doctors',
    ])
    expect(withDoctorsSection([], [d('x')], 1).map((x) => x.key)).toEqual(['doctors'])
  })
  it('caps the preview at 5 and flags more', () => {
    const many = ['1', '2', '3', '4', '5', '6'].map(d)
    const out = withDoctorsSection(sections, many, 6)
    expect(out[1].data).toHaveLength(5)
    expect(out[1]).toMatchObject({ more: true })
    expect(withDoctorsSection(sections, many.slice(0, 5), 12)[1]).toMatchObject({ more: true })
  })
  it('omits the section when there are none', () => {
    expect(withDoctorsSection(sections, [], 0)).toBe(sections)
  })
})
