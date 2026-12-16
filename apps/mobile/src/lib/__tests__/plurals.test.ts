import { arabicCount, definite, doctorsCount, placesCount } from '../plurals'

describe('Arabic counts', () => {
  it('places: واحد, dual, plural up to 10, singular from 11', () => {
    expect([1, 2, 3, 10, 11, 12, 25, 100].map((n) => placesCount(n))).toEqual([
      'مكان واحد',
      'مكانين',
      '3 أماكن',
      '10 أماكن',
      '11 مكان',
      '12 مكان',
      '25 مكان',
      '100 مكان',
    ])
  })

  it('doctors follow the same rule', () => {
    expect([1, 2, 5, 11].map((n) => doctorsCount(n))).toEqual([
      'دكتور واحد',
      'دكتورين',
      '5 دكاترة',
      '11 دكتور',
    ])
  })

  it('works for any noun a new world brings', () => {
    const forms = {
      one: 'كرسي واحد',
      two: 'كرسيين',
      few: 'كراسي',
      many: 'كرسي',
    }
    expect([1, 2, 4, 15].map((n) => arabicCount(n, forms))).toEqual([
      'كرسي واحد',
      'كرسيين',
      '4 كراسي',
      '15 كرسي',
    ])
  })
})

describe('definite', () => {
  it('adds ال once', () => {
    expect(definite('صيدليات')).toBe('الصيدليات')
    expect(definite('الصيدليات')).toBe('الصيدليات')
    expect(definite('سوبر ماركت')).toBe('السوبر ماركت')
  })
})
