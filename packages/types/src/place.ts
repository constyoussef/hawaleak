export enum PlaceType {
  RESTAURANT = "RESTAURANT",
  CAFE = "CAFE",
  PHARMACY = "PHARMACY",
  CLINIC = "CLINIC",
  BARBERSHOP = "BARBERSHOP",
  GYM = "GYM",
}

export enum EntryStatus {
  NOT_STARTED = "NOT_STARTED",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETE = "COMPLETE",
  NEEDS_REVIEW = "NEEDS_REVIEW",
}

export interface Place {
  id: string
  name: string
  type: PlaceType
  crowdStatus: "LOW" | "MODERATE" | "HIGH"
  lat: number
  lng: number
  openHours: Record<string, { open: string; close: string }>
  createdAt: Date
  updatedAt: Date
}
