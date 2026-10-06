import { z } from 'zod'
import { optionalChoice, sharedPlaceSchema } from './shared.schema'
import { OPTIONS } from './options'

export const barbershopSchema = sharedPlaceSchema.extend({
  barbershopType: optionalChoice(OPTIONS.barbershopType),
  chairCount: z.string().optional(),
  services: z.array(z.enum(OPTIONS.services)).default([]),
  hasBooking: z.boolean().default(false),
  acceptsWalkIn: z.boolean().default(true),
  avgWaitTime: optionalChoice(OPTIONS.avgWaitTime),
  priceRange: optionalChoice(OPTIONS.priceRange),
})

export type BarbershopFormData = z.infer<typeof barbershopSchema>
