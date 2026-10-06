import { z } from 'zod'
import { optionalChoice, sharedPlaceSchema } from './shared.schema'
import { OPTIONS } from './options'

export const gymSchema = sharedPlaceSchema.extend({
  gymType: optionalChoice(OPTIONS.gymType),
  activities: z.array(z.enum(OPTIONS.activities)).default([]),
  hasPersonalTrainer: z.boolean().default(false),
  hasPool: z.boolean().default(false),
  hasSauna: z.boolean().default(false),
  hasLockers: z.boolean().default(false),
  hasCafeteria: z.boolean().default(false),
  hasParking: z.boolean().default(false),
  subscriptionSystems: z.array(z.enum(OPTIONS.subscriptionSystems)).default([]),
  monthlyPriceRange: optionalChoice(OPTIONS.monthlyPriceRange),
})

export type GymFormData = z.infer<typeof gymSchema>
