import { isPublicToken } from '../mapbox'

describe('isPublicToken', () => {
  it('accepts a public pk. token', () => {
    expect(isPublicToken('pk.eyJ1IjoiaGF3YWxlYWsifQ.abc-DEF_123')).toBe(true)
  })

  it.each([undefined, '', 'your_token_here', 'sk.eyJ1Ijoi.abc', 'pk.'])(
    'rejects %p so the screen falls back to a list',
    (token) => {
      expect(isPublicToken(token)).toBe(false)
    },
  )
})
