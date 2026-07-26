import { z } from "zod"
import { sharedPlaceSchema } from "./shared.schema"

export const pharmacySchema = sharedPlaceSchema.extend({
  pharmacistName: z.string().optional(),
  isOpen24Hours: z.boolean().default(false),
  hasBloodPressure: z.boolean().default(false),
  hasBloodSugar: z.boolean().default(false),
  hasLabTests: z.boolean().default(false),
  hasCosmeticsSection: z.boolean().default(false),
  acceptsInsurance: z.boolean().default(false),
  insuranceTypes: z.string().optional(),
})

export type PharmacyFormData = z.infer<typeof pharmacySchema>
