import { z } from "zod"
import { PlaceType, CrowdStatus, EntryStatus } from "@hawaleak/types"

/** Error messages are translation keys under `forms.errors`. */

/** An optional choice from an OPTIONS group. An empty select ("") or a
 *  null from the API means "not set" rather than an invalid value. */
export const optionalChoice = <T extends Readonly<Record<string, string>>>(options: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), z.enum(options).optional())

const optionalUrl = z.string().url("invalidUrl").optional().or(z.literal(""))

export const sharedPlaceSchema = z.object({
  name: z.string().trim().min(1, "required"),
  nameAr: z.string().optional(),
  type: z.nativeEnum(PlaceType),
  lat: z.number({ error: "required" }).min(-90, "invalidLat").max(90, "invalidLat"),
  lng: z.number({ error: "required" }).min(-180, "invalidLng").max(180, "invalidLng"),
  address: z.string().optional(),
  addressAr: z.string().optional(),
  district: z.string().optional(),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  instagram: optionalUrl,
  facebook: optionalUrl,
  coverImage: optionalUrl,
  openHours: z.string().optional(),
  closingDay: z.string().optional(),
  wifiSsid: z.string().optional(),
  acceptsCards: z.boolean().default(false),
  crowdStatus: z.nativeEnum(CrowdStatus).default(CrowdStatus.LOW),
  entryStatus: z.nativeEnum(EntryStatus).default(EntryStatus.NOT_STARTED),
  offerings: z.string().trim().max(300, "tooLong").optional(),
  notes: z.string().optional(),
})

export type SharedPlaceFormData = z.infer<typeof sharedPlaceSchema>
