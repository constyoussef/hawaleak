export enum UserRole {
  USER = "USER",
  PLACE_OWNER = "PLACE_OWNER",
  ADMIN = "ADMIN",
  DATA_ENTRY = "DATA_ENTRY",
}

export interface User {
  id: string
  email: string
  role: UserRole
  loyaltyPoints: number
  createdAt: Date
}
