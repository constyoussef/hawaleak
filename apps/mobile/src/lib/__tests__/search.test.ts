import type { PublicPlace } from '@hawaleak/types'
import { groupSearchResults } from '../search'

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
