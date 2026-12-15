import {
  buildAccessUpdate,
  buildContactUpdate,
  buildDetailsUpdate,
  buildPhotosUpdate,
  cleanPhone,
  phoneProblem,
} from '../ownerPayload'

describe('phones', () => {
  it('cleans spaces, dashes and Arabic digits', () => {
    expect(cleanPhone('٠١٠ 1234-5678')).toBe('01012345678')
    expect(cleanPhone(' +20 100 000 0000')).toBe('+201000000000')
  })
  it('accepts empty and plausible numbers, rejects junk', () => {
    expect(phoneProblem('')).toBeNull()
    expect(phoneProblem('01012345678')).toBeNull()
    expect(phoneProblem('123')).not.toBeNull()
  })
})

describe('payload builders', () => {
  it('contact: empty clears', () => {
    expect(buildContactUpdate('010 1234 5678', '')).toEqual({
      phone: '01012345678',
      whatsapp: null,
    })
  })
  it('details: trims and caps offerings; empty clears', () => {
    expect(buildDetailsUpdate('  بيتزا  ', true)).toEqual({
      offerings: 'بيتزا',
      hasDelivery: true,
    })
    expect(buildDetailsUpdate('   ', false)).toEqual({
      offerings: '',
      hasDelivery: false,
    })
    expect(buildDetailsUpdate('x'.repeat(400), false).offerings).toHaveLength(
      300,
    )
  })
  it('photos: only what changed', () => {
    expect(buildPhotosUpdate({ coverImage: 'https://x/a.jpg' })).toEqual({
      coverImage: 'https://x/a.jpg',
    })
    expect(buildPhotosUpdate({})).toEqual({})
  })
})

describe('access fields', () => {
  const blank = {
    landmarkAr: '',
    accessNotesAr: '',
    landmark: '',
    accessNotes: '',
  }
  it('trims, limits and clears blanks with null', () => {
    expect(
      buildAccessUpdate({
        ...blank,
        landmarkAr: ' جنب البنك ',
        accessNotesAr: 'x'.repeat(400),
      }),
    ).toEqual({
      landmarkAr: 'جنب البنك',
      accessNotesAr: 'x'.repeat(300),
      landmark: null,
      accessNotes: null,
    })
  })
  it('rides along with the details update, and never carries street, number or pin', () => {
    const body = buildDetailsUpdate('بيتزا', true, {
      ...blank,
      landmarkAr: 'قدام الجامع',
    })
    expect(body).toMatchObject({
      offerings: 'بيتزا',
      hasDelivery: true,
      landmarkAr: 'قدام الجامع',
    })
    for (const k of [
      'street',
      'streetAr',
      'buildingNumber',
      'lat',
      'lng',
      'accuracyM',
    ])
      expect(body).not.toHaveProperty(k)
    expect(buildDetailsUpdate('x', false)).toEqual({
      offerings: 'x',
      hasDelivery: false,
    })
  })
})
