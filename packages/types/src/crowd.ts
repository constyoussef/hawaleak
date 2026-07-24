export interface CrowdUpdate {
  id: string
  placeId: string
  userId: string
  status: "LOW" | "MODERATE" | "HIGH"
  verificationMethod: "GPS" | "WIFI" | "QR"
  createdAt: Date
}
