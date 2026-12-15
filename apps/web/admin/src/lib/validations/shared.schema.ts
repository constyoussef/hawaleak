import { z } from "zod"
import { CrowdStatus, EntryStatus } from "@hawaleak/types"

/** Error messages are translation keys under `forms.errors`. */

const optionalUrl = z.string().url("invalidUrl").optional().or(z.literal(""))

/** Every place, whatever its category. Category fields are data (M1.2). */
export const placeSchema = z.object({
  name: z.string().trim().min(1, "required"),
  nameAr: z.string().optional(),
  lat: z.number({ error: "required" }).min(-90, "invalidLat").max(90, "invalidLat"),
  lng: z.number({ error: "required" }).min(-180, "invalidLng").max(180, "invalidLng"),
  address: z.string().optional(),
  addressAr: z.string().optional(),
  district: z.string().optional(),
  // Structured address and access text (BL1.4); the API trims and turns blank into null.
  street: z.string().trim().max(120, "tooLong").optional(),
  streetAr: z.string().trim().max(120, "tooLong").optional(),
  buildingNumber: z.string().trim().max(20, "tooLong").optional(),
  landmark: z.string().trim().max(120, "tooLong").optional(),
  landmarkAr: z.string().trim().max(120, "tooLong").optional(),
  accessNotes: z.string().trim().max(300, "tooLong").optional(),
  accessNotesAr: z.string().trim().max(300, "tooLong").optional(),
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
  // Shared Place columns that used to sit in the restaurant form.
  hasDelivery: z.boolean().default(false),
  menuUrl: optionalUrl,
  /** Category attribute inputs by key; checked and sent by AttributeFields' helpers. */
  attributes: z.record(z.string(), z.unknown()).default({}),
})

export type PlaceFormData = z.infer<typeof placeSchema>
