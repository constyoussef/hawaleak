export enum PlaceType {
  RESTAURANT = "RESTAURANT",
  CAFE = "CAFE",
  PHARMACY = "PHARMACY",
  BARBERSHOP = "BARBERSHOP",
  SUPERMARKET = "SUPERMARKET",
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
