export enum CrowdStatus {
  LOW = "LOW",
  MODERATE = "MODERATE",
  HIGH = "HIGH",
}

export interface CrowdUpdate {
  id: string
  placeId: string
  userId: string
  status: CrowdStatus
  verificationMethod: "GPS" | "WIFI" | "QR"
  createdAt: Date
}
