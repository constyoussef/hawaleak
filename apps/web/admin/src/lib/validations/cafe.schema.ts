import { z } from 'zod'
import { sharedPlaceSchema } from './shared.schema'

export const cafeSchema = sharedPlaceSchema.extend({
  cafeType: z
    .enum(['Specialty Coffee', 'كافيه عادي', 'سلسلة', 'إيطالي'])
    .optional(),
  avgOrderPrice: z
    .enum(['أقل من 100ج', '100-200ج', '200-350ج', 'أكثر من 350ج'])
    .optional(),
  hasFreeWifi: z.boolean().default(false),
  suitableForWork: z.boolean().default(false),
  hasChargingSpots: z.boolean().default(false),
  hasOutdoorSeating: z.boolean().default(false),
  noiseLevel: z.enum(['هادي جداً', 'هادي', 'متوسط', 'صاخب']).optional(),
})

export type CafeFormData = z.infer<typeof cafeSchema>
