import type { AuthResponse } from "./owner"

/** POST /rider/auth/login (P7.0.2): an AuthResponse (aud `delivery`) plus the first-sign-in flag. */
export interface RiderAuthResponse {
  data: AuthResponse["data"] & {
    /** True until the rider sets their own password (POST /rider/auth/password). */
    mustChangePassword: boolean
  }
}

/** POST /rider/auth/login */
export interface RiderLoginInput {
  phone: string
  password: string
}

/** POST /rider/auth/password */
export interface RiderPasswordInput {
  currentPassword: string
  newPassword: string
}
