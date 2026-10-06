import { z } from 'zod'
import { optionalChoice, sharedPlaceSchema } from './shared.schema'
import { OPTIONS } from './options'

export const restaurantSchema = sharedPlaceSchema.extend({
  cuisineType: optionalChoice(OPTIONS.cuisineType),
  avgMealPrice: optionalChoice(OPTIONS.avgMealPrice),
  hasDelivery: z.boolean().default(false),
  hasTableReservation: z.boolean().default(false),
  hasOutdoorSeating: z.boolean().default(false),
  menuUrl: z.string().url('invalidUrl').optional().or(z.literal('')),
})

export type RestaurantFormData = z.infer<typeof restaurantSchema>
