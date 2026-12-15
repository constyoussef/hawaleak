import 'reflect-metadata'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { ThrottlerGuard } from '@nestjs/throttler'
import { ENGAGEMENT_LIMIT, PlacesController } from './places.controller'

describe('like and save throttling', () => {
  it.each([
    ['like', PlacesController.prototype.setLiked],
    ['save', PlacesController.prototype.setSaved],
  ])('%s is throttled at 30/min per IP and stays public', (_n, handler) => {
    expect(ENGAGEMENT_LIMIT.default).toEqual({ limit: 30, ttl: 60_000 })
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(30)
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000)
    // Only the throttler: no JWT or permission guard, so it stays public.
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([ThrottlerGuard])
  })
})
