import { z } from 'zod'
import { DoctorTitle, Specialty } from '@hawaleak/types'

const hoursRowSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  opensMin: z.number().int().min(0).max(1440),
  closesMin: z.number().int().min(0).max(1440),
})

/** Mirrors the API's CreateDoctorDto / PracticeInputDto limits. */
export const doctorFormSchema = z.object({
  name: z.string().trim().min(1, 'required').max(120, 'tooLong'),
  nameAr: z.string().trim().max(120, 'tooLong'),
  title: z.nativeEnum(DoctorTitle),
  specialty: z.nativeEnum(Specialty),
  notes: z.string().trim().max(500, 'tooLong'),
  /** Whole EGP; empty string = no fee. */
  fee: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) <= 100000), 'invalidFee'),
  bookingByPhone: z.boolean(),
  bookingPhone: z.string().trim().max(30, 'tooLong'),
  hours: z.array(hoursRowSchema).max(42, 'tooManyHours'),
})

export type DoctorFormData = z.infer<typeof doctorFormSchema>
export type DoctorHoursRow = z.infer<typeof hoursRowSchema>
