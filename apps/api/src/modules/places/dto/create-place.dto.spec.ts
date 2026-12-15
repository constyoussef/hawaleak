import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { CreatePlaceDto } from './create-place.dto'
import { UpdatePlaceDto } from './update-place.dto'

const errorsFor = async (Dto: new () => object, body: object) =>
  (await validate(plainToInstance(Dto, body))).map((e) => e.property)

const base = { name: 'Pharmacy', lat: 30.73, lng: 31.8 }

describe('place coordinates', () => {
  it.each([
    ['a valid Faqous point', 30.73, 31.8, []],
    ['the boundaries', 90, -180, []],
    ['the opposite boundaries', -90, 180, []],
    ['latitude above 90', 91, 31.8, ['lat']],
    ['longitude below -180', 30.73, -181, ['lng']],
    ['both out of range', -90.5, 180.5, ['lat', 'lng']],
  ])('create: %s', async (_n, lat, lng, bad) => {
    expect(await errorsFor(CreatePlaceDto, { ...base, lat, lng })).toEqual(bad)
  })

  it('create: numeric strings are still rejected (numbers stay numbers)', async () => {
    expect(await errorsFor(CreatePlaceDto, { ...base, lat: '30.7' })).toEqual(['lat'])
  })

  it('update inherits the range checks, and may omit the point', async () => {
    expect(await errorsFor(UpdatePlaceDto, { lat: 91 })).toEqual(['lat'])
    expect(await errorsFor(UpdatePlaceDto, { lng: -181 })).toEqual(['lng'])
    expect(await errorsFor(UpdatePlaceDto, { lat: 90, lng: -180 })).toEqual([])
    expect(await errorsFor(UpdatePlaceDto, { name: 'x' })).toEqual([])
  })
})
