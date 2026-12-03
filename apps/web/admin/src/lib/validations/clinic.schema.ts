import { z } from 'zod'
import { sharedPlaceSchema } from './shared.schema'

export const clinicSchema = sharedPlaceSchema.extend({
  hasOnlineBooking: z.boolean().default(false),
  acceptsClinicInsurance: z.boolean().default(false),
  clinicInsuranceTypes: z.string().optional(),
})

export type ClinicFormData = z.infer<typeof clinicSchema>
