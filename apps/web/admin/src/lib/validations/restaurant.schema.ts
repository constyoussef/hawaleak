import { z } from "zod"
import { sharedPlaceSchema } from "./shared.schema"

export const restaurantSchema = sharedPlaceSchema.extend({
  cuisineType: z.enum(["مصري", "إيطالي", "أمريكي", "آسيوي", "بحري", "مشويات", "مشكل"]).optional(),
  avgMealPrice: z.enum(["أقل من 100ج", "100-200ج", "200-400ج", "أكثر من 400ج"]).optional(),
  hasDelivery: z.boolean().default(false),
  hasTableReservation: z.boolean().default(false),
  hasOutdoorSeating: z.boolean().default(false),
  menuUrl: z.string().url().optional().or(z.literal("")),
})

export type RestaurantFormData = z.infer<typeof restaurantSchema>
