import { z } from "zod"
import { sharedPlaceSchema } from "./shared.schema"

export const clinicSchema = sharedPlaceSchema.extend({
  specialty: z.enum([
    "عيون",
    "أسنان",
    "باطنة",
    "جلدية",
    "أطفال",
    "نساء وتوليد",
    "عظام",
    "قلب",
    "أنف وأذن وحنجرة",
    "مخ وأعصاب",
  ]).optional(),
  doctorName: z.string().optional(),
  doctorTitle: z.enum(["دكتور", "أستاذ دكتور", "استشاري"]).optional(),
  consultationFee: z.string().optional(),
  hasOnlineBooking: z.boolean().default(false),
  acceptsClinicInsurance: z.boolean().default(false),
  clinicInsuranceTypes: z.string().optional(),
  attendanceDays: z.string().optional(),
  hasMultipleDoctors: z.boolean().default(false),
})

export type ClinicFormData = z.infer<typeof clinicSchema>
