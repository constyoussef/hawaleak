import { isImageUrl } from '../media'

describe('isImageUrl', () => {
  it('accepts image files, ignoring query and hash', () => {
    expect(isImageUrl('https://photos.hawaleak.com/places/abc.jpg')).toBe(true)
    expect(isImageUrl('https://x.r2.dev/places/abc.JPEG?v=2')).toBe(true)
    expect(isImageUrl('https://cdn.example.com/menu.webp#top')).toBe(true)
  })

  it('rejects links and empty values', () => {
    expect(isImageUrl('https://facebook.com/pizzafaqous/menu')).toBe(false)
    expect(isImageUrl('https://example.com/jpg')).toBe(false)
    expect(isImageUrl('')).toBe(false)
    expect(isImageUrl(null)).toBe(false)
    expect(isImageUrl(undefined)).toBe(false)
  })
})
