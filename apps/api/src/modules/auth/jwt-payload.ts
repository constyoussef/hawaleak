import { UserRole } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  /** Staff tokens carry the email. */
  email?: string | null;
  /** Owner tokens carry the canonical phone. */
  phone?: string | null;
  /**
   * Session id (P1.1). Tokens issued before P1.1 have none and stay valid
   * until they expire; tokens with one fail once the session is revoked.
   */
  sid?: string;
  /** Audience: `app`, `admin`, `business` or `delivery` (set by the signer). */
  aud?: string | string[];
  /**
   * How the sign-in was proven (RFC 8176): `['pwd', 'otp']` once the
   * second factor was checked (P1.6); absent for password-only sessions.
   */
  amr?: string[];
}
