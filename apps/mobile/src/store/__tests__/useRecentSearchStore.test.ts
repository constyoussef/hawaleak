import { RECENT_SEARCH_LIMIT, useRecentSearchStore } from '../useRecentSearchStore'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)

const get = () => useRecentSearchStore.getState()

beforeEach(() => get().clear())

describe('useRecentSearchStore', () => {
  it('keeps the most recent first, trims and collapses spaces, keeps the typed case', () => {
    get().add('  Panadol  Extra ')
    get().add('صيدلية   النور')
    expect(get().recent).toEqual(['صيدلية النور', 'Panadol Extra'])
  })

  it('dedupes: a repeat moves to the front', () => {
    get().add('a')
    get().add('b')
    get().add('A ')
    expect(get().recent).toEqual(['A', 'b'])
  })

  it('ignores empty queries', () => {
    get().add('   ')
    expect(get().recent).toEqual([])
  })

  it('keeps only the last 8', () => {
    for (let i = 1; i <= 10; i++) get().add(`q${i}`)
    expect(get().recent).toHaveLength(RECENT_SEARCH_LIMIT)
    expect(get().recent[0]).toBe('q10')
    expect(get().recent).not.toContain('q2')
  })

  it('removes one and clears all', () => {
    get().add('a')
    get().add('b')
    get().remove('A')
    expect(get().recent).toEqual(['b'])
    get().clear()
    expect(get().recent).toEqual([])
  })
})
