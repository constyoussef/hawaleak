import { layoutRows, pickLead } from '../layout'

describe('layoutRows', () => {
  it.each(Array.from({ length: 15 }, (_, n) => n))('closes cleanly with %i tiles', (n) => {
    const items = Array.from({ length: n }, (_, i) => i)
    const rows = layoutRows(items)
    expect(rows.flatMap((r) => r.items)).toEqual(items)
    rows.forEach((r, i) => {
      expect(r.items.length).toBe(r.wide ? 1 : 2)
      expect(r.weights.length).toBe(r.items.length)
      if (r.wide) expect(i).toBe(rows.length - 1)
    })
    expect(rows.filter((r) => r.wide).length).toBe(n % 2)
  })

  it('alternates weights so the rows have a rhythm', () => {
    const rows = layoutRows([1, 2, 3, 4])
    expect(rows.map((r) => r.weights)).toEqual([[3, 2], [2, 3]])
  })
})

describe('pickLead', () => {
  const items = [
    { key: 'pharmacy', count: 0 },
    { key: 'restaurant', count: 5 },
    { key: 'cafe', count: 2 },
    { key: 'doctors', count: 0 },
  ]
  it('never leads with a category that has no places', () => {
    expect(pickLead(items, { daytime: false, openCounts: {} })).toBeUndefined()
    expect(pickLead(items, { daytime: true, openCounts: {} })).toBeUndefined()
  })
  it('falls back to the category with the most places open now', () => {
    expect(pickLead(items, { daytime: false, openCounts: { restaurant: 1, cafe: 3 } })).toEqual({ key: 'cafe', reason: 'busiest' })
  })
  it('leads with the time-relevant one when it has places', () => {
    const withPharmacy = items.map((i) => (i.key === 'pharmacy' ? { ...i, count: 3 } : i))
    expect(pickLead(withPharmacy, { daytime: false, openCounts: { cafe: 9 } })).toEqual({ key: 'pharmacy', reason: 'timely' })
    const withDoctors = items.map((i) => (i.key === 'doctors' ? { ...i, count: 4 } : i))
    expect(pickLead(withDoctors, { daytime: true, openCounts: {} })).toEqual({ key: 'doctors', reason: 'timely' })
  })
})
