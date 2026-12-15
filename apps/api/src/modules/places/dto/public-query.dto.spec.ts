import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { InBoundsQueryDto, tryParseBbox } from './public-query.dto'

const errorsFor = async (plain: Record<string, unknown>) =>
  (await validate(plainToInstance(InBoundsQueryDto, plain))).map((e) => e.property)

describe('InBoundsQueryDto bbox', () => {
  it('accepts a valid box and parses it in minLng,minLat,maxLng,maxLat order', async () => {
    expect(await errorsFor({ bbox: '31.7,30.6,31.9,30.8' })).toEqual([])
    expect(tryParseBbox('31.7,30.6,31.9,30.8')).toEqual([31.7, 30.6, 31.9, 30.8])
  })

  it('accepts a span of exactly 0.5 degrees', () => {
    expect(tryParseBbox('31,30,31.5,30.5')).toEqual([31, 30, 31.5, 30.5])
  })

  it.each([
    ['too few numbers', '31.7,30.6,31.9'],
    ['too many numbers', '31.7,30.6,31.9,30.8,1'],
    ['an empty part', '31.7,,31.9,30.8'],
    ['NaN', '31.7,abc,31.9,30.8'],
    ['Infinity', '31.7,30.6,Infinity,30.8'],
    ['longitude out of range', '179.9,30,181,30.2'],
    ['latitude out of range', '31,89.9,31.2,91'],
    ['min equal to max (lng)', '31.7,30.6,31.7,30.8'],
    ['min above max (lat)', '31.7,30.9,31.9,30.8'],
    ['a span over 0.5 degrees wide', '31,30,31.6,30.2'],
    ['a span over 0.5 degrees tall', '31,30,31.2,30.6'],
  ])('rejects %s', async (_name, bbox) => {
    expect(tryParseBbox(bbox)).toBeNull()
    expect(await errorsFor({ bbox })).toContain('bbox')
  })

  it('requires bbox', async () => {
    expect(await errorsFor({})).toContain('bbox')
  })

  it('defaults limit to 200 and bounds it to 1..500', async () => {
    expect(plainToInstance(InBoundsQueryDto, { bbox: '31,30,31.1,30.1' }).limit).toBe(200)
    expect(await errorsFor({ bbox: '31,30,31.1,30.1', limit: '500' })).toEqual([])
    expect(await errorsFor({ bbox: '31,30,31.1,30.1', limit: '501' })).toContain('limit')
    expect(await errorsFor({ bbox: '31,30,31.1,30.1', limit: '0' })).toContain('limit')
  })
})
