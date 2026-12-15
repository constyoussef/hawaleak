import { bboxFromCorners, bboxParam, isQueryable, isTooWide, roundBbox } from '../mapBounds'

describe('mapBounds', () => {
  const view = bboxFromCorners([31.81, 30.745], [31.79, 30.72])

  it('turns the map corners into a bbox', () => {
    expect(view).toEqual({ minLng: 31.79, minLat: 30.72, maxLng: 31.81, maxLat: 30.745 })
  })

  it('keeps the box inside the world', () => {
    const b = bboxFromCorners([200, 95], [-200, -95])
    expect(b).toEqual({ minLng: -180, minLat: -90, maxLng: 180, maxLat: 90 })
  })

  it('flags a view wider than the API limit on either axis', () => {
    expect(isTooWide(view)).toBe(false)
    expect(isTooWide(bboxFromCorners([32.4, 30.745], [31.79, 30.72]))).toBe(true)
    expect(isTooWide(bboxFromCorners([31.81, 31.4], [31.79, 30.72]))).toBe(true)
  })

  it('rounds to a ~100 m grid so tiny pans share a key', () => {
    const a = roundBbox(bboxFromCorners([31.8101, 30.7451], [31.7901, 30.7201]))
    const b = roundBbox(bboxFromCorners([31.8104, 30.7449], [31.7898, 30.7204]))
    expect(bboxParam(a)).toBe('31.79,30.72,31.81,30.745')
    expect(bboxParam(b)).toBe(bboxParam(a))
  })

  it('a rounded, not-too-wide box is always accepted by the API rule', () => {
    const edge = bboxFromCorners([32.2899, 30.7449], [31.8, 30.72])
    expect(isTooWide(edge)).toBe(false)
    expect(isQueryable(roundBbox(edge))).toBe(true)
  })

  it('rejects empty and oversized boxes', () => {
    expect(isQueryable({ minLng: 31.8, maxLng: 31.8, minLat: 30, maxLat: 30.1 })).toBe(false)
    expect(isQueryable({ minLng: 31, maxLng: 31.6, minLat: 30, maxLat: 30.1 })).toBe(false)
  })
})
