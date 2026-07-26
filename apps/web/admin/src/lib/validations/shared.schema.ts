import { z } from "zod"
import { PlaceType, CrowdStatus, EntryStatus } from "@hawaleak/types"

export const sharedPlaceSchema = z.object({
  name: z.string().min(1, "Name is required"),
  nameAr: z.string().optional(),
  type: z.nativeEnum(PlaceType),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().optional(),
  addressAr: z.string().optional(),
  district: z.string().optional(),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  instagram: z.string().url().optional().or(z.literal("")),
  facebook: z.string().url().optional().or(z.literal("")),
  coverImage: z.string().url().optional().or(z.literal("")),
  openHours: z.string().optional(),
  closingDay: z.string().optional(),
  wifiSsid: z.string().optional(),
  acceptsCards: z.boolean().default(false),
  crowdStatus: z.nativeEnum(CrowdStatus).default(CrowdStatus.LOW),
  entryStatus: z.nativeEnum(EntryStatus).default(EntryStatus.NOT_STARTED),
  notes: z.string().optional(),
})

export type SharedPlaceFormData = z.infer<typeof sharedPlaceSchema>
