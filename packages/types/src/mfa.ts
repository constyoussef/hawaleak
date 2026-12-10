/**
 * Admin two-step sign-in (P1.6). An admin-app sign-in (`X-Client-App:
 * admin`) for an account with two-step sign-in answers POST /auth/login
 * with a challenge instead of tokens.
 */
export interface MfaChallenge {
  /** `verify`: send a code to POST /auth/login/mfa. `enroll`: set up an
   *  authenticator first (POST /auth/login/mfa/setup, then /enable). */
  mfa: "verify" | "enroll"
  /** Short-lived; proves the password step. Not an access token. */
  mfaToken: string
  /** ISO */
  expiresAt: string
}

export interface MfaChallengeResponse {
  data: MfaChallenge
}

/** POST /auth/login/mfa: a 6-digit code or a backup code. Returns AuthResponse. */
export interface MfaLoginInput {
  mfaToken: string
  code: string
}

/** POST /auth/mfa/setup, /auth/login/mfa/setup: shown once, for the QR code. */
export interface MfaSetup {
  /** Base32, for typing in by hand. */
  secret: string
  otpauthUri: string
}

/** POST /auth/mfa/enable, /auth/mfa/backup-codes, /auth/login/mfa/enable: shown once. */
export interface MfaBackupCodes {
  backupCodes: string[]
}

/** GET /auth/mfa, and the answer to POST /auth/mfa/disable */
export interface MfaStatus {
  enabled: boolean
  /** ISO */
  enabledAt: string | null
  backupCodesLeft: number
  /** `MFA_REQUIRED=on`: admins can't turn it off, and must set it up to sign in. */
  required: boolean
}
