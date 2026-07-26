import { z } from "zod"
import { sharedPlaceSchema } from "./shared.schema"

export const gymSchema = sharedPlaceSchema.extend({
  gymType: z
    .enum(["جيم عام", "لادي جيم", "جيم عام ولادي", "CrossFit", "يوغا وبيلاتيس", "فنون قتالية"])
    .optional(),
  activities: z
    .array(
      z.enum([
        "كارديو",
        "رفع أثقال",
        "CrossFit",
        "يوغا",
        "بيلاتيس",
        "زومبا",
        "سباحة",
        "فنون قتالية",
        "بوكسينج",
        "سبينينج",
      ])
    )
    .default([]),
  hasPersonalTrainer: z.boolean().default(false),
  hasPool: z.boolean().default(false),
  hasSauna: z.boolean().default(false),
  hasLockers: z.boolean().default(false),
  hasCafeteria: z.boolean().default(false),
  hasParking: z.boolean().default(false),
  subscriptionSystems: z.array(z.enum(["شهري", "ربع سنوي", "نصف سنوي", "سنوي", "يومي"])).default([]),
  monthlyPriceRange: z.enum(["أقل من 500ج", "500-1000ج", "1000-2000ج", "أكثر من 2000ج"]).optional(),
})

export type GymFormData = z.infer<typeof gymSchema>
