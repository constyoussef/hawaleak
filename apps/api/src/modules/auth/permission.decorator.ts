import { SetMetadata } from '@nestjs/common'
import type { PlatformPermission } from './permissions'

export const PERMISSION_KEY = 'platform_permission'

/** The platform permission a route needs; checked by `PermissionGuard`. */
export const Permission = (permission: PlatformPermission) => SetMetadata(PERMISSION_KEY, permission)
