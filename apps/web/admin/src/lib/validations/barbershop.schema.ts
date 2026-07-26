import { z } from "zod"
import { sharedPlaceSchema } from "./shared.schema"

export const barbershopSchema = sharedPlaceSchema.extend({
  barbershopType: z.enum(["رجالي", "سيدات", "رجالي وسيدات"]).optional(),
  chairCount: z.string().optional(),
  services: z
    .array(
      z.enum([
        "حلاقة",
        "تشكيل اللحية",
        "قص شعر سيدات",
        "صبغة شعر",
        "كيراتين",
        "مانيكير",
        "بيديكير",
        "عناية بالبشرة",
      ])
    )
    .default([]),
  hasBooking: z.boolean().default(false),
  acceptsWalkIn: z.boolean().default(true),
  avgWaitTime: z.enum(["لا يوجد انتظار", "أقل من 15 دقيقة", "15-30 دقيقة", "أكثر من 30 دقيقة"]).optional(),
  priceRange: z.enum(["اقتصادي (أقل من 100ج)", "متوسط (100-250ج)", "مرتفع (250ج+)"]).optional(),
})

export type BarbershopFormData = z.infer<typeof barbershopSchema>
