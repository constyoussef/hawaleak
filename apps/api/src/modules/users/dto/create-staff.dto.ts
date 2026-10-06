import { IsEmail, IsIn, IsString, MinLength } from 'class-validator';
import { UserRole } from '@prisma/client';
import { STAFF_ROLES } from '../../auth/roles.decorator';

export class CreateStaffDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsIn(STAFF_ROLES)
  role!: UserRole;
}
