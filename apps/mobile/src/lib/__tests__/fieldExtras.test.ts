import { fieldExtras } from '../fieldExtras'

describe('fieldExtras', () => {
  it('sends trimmed offerings and the menu URL', () => {
    expect(fieldExtras({ offerings: ' شاورما ' }, 'https://x/y.jpg')).toEqual({
      offerings: 'شاورما',
      menuUrl: 'https://x/y.jpg',
    })
  })

  it('sends empty offerings so clearing it in edit mode clears it on the server', () => {
    expect(fieldExtras({ offerings: '   ' })).toEqual({ offerings: '' })
  })

  it('omits offerings for old drafts without the field, and a missing menu URL', () => {
    expect(fieldExtras({})).toEqual({})
  })
})
