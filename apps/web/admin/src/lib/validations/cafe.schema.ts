import { z } from 'zod'
import { optionalChoice, sharedPlaceSchema } from './shared.schema'
import { OPTIONS } from './options'

export const cafeSchema = sharedPlaceSchema.extend({
  cafeType: optionalChoice(OPTIONS.cafeType),
  avgOrderPrice: optionalChoice(OPTIONS.avgOrderPrice),
  hasFreeWifi: z.boolean().default(false),
  suitableForWork: z.boolean().default(false),
  hasChargingSpots: z.boolean().default(false),
  hasOutdoorSeating: z.boolean().default(false),
  noiseLevel: optionalChoice(OPTIONS.noiseLevel),
})

export type CafeFormData = z.infer<typeof cafeSchema>
