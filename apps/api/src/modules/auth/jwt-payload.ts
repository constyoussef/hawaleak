import { UserRole } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  /** Staff tokens carry the email. */
  email?: string | null;
  /** Owner tokens carry the canonical phone. */
  phone?: string | null;
}
