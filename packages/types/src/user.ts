export enum UserRole {
  USER = "USER",
  PLACE_OWNER = "PLACE_OWNER",
  ADMIN = "ADMIN",
}

export interface User {
  id: string
  email: string
  role: UserRole
  loyaltyPoints: number
  createdAt: Date
}
