import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** Roles allowed to sign in to the admin panel. */
export const STAFF_ROLES: UserRole[] = [UserRole.ADMIN, UserRole.DATA_ENTRY];
