import { z } from 'zod'
import { optionalChoice, sharedPlaceSchema } from './shared.schema'
import { OPTIONS } from './options'

export const clinicSchema = sharedPlaceSchema.extend({
  specialty: optionalChoice(OPTIONS.specialty),
  doctorName: z.string().optional(),
  doctorTitle: optionalChoice(OPTIONS.doctorTitle),
  consultationFee: z.string().optional(),
  hasOnlineBooking: z.boolean().default(false),
  acceptsClinicInsurance: z.boolean().default(false),
  clinicInsuranceTypes: z.string().optional(),
  attendanceDays: z.string().optional(),
  hasMultipleDoctors: z.boolean().default(false),
})

export type ClinicFormData = z.infer<typeof clinicSchema>
