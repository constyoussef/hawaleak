import { telUrl, whatsappUrl } from '../contact'

describe('telUrl', () => {
  it('strips spaces and dashes', () => {
    expect(telUrl('012 3456-7890')).toBe('tel:01234567890')
  })
  it('keeps a leading +', () => {
    expect(telUrl('+20 123 456 7890')).toBe('tel:+201234567890')
  })
})

describe('whatsappUrl', () => {
  it('turns a local 01 mobile into 201', () => {
    expect(whatsappUrl('01012345678')).toBe('https://wa.me/201012345678')
    expect(whatsappUrl('010 1234-5678')).toBe('https://wa.me/201012345678')
  })
  it('keeps numbers already in international form', () => {
    expect(whatsappUrl('201012345678')).toBe('https://wa.me/201012345678')
    expect(whatsappUrl('+20 101 234 5678')).toBe('https://wa.me/201012345678')
    expect(whatsappUrl('00201012345678')).toBe('https://wa.me/201012345678')
  })
})
