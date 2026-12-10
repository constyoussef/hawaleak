import { BusinessRole } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

/** Roles a member can be given; Owner moves only through ownership transfer. */
export const ASSIGNABLE_ROLES = Object.values(BusinessRole).filter((r) => r !== BusinessRole.OWNER);
type AssignableRole = Exclude<BusinessRole, 'OWNER'>;

/** PATCH /businesses/:id */
export class UpdateBusinessDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(120)
  nameAr?: string | null;
}

/** PATCH /businesses/:id/members/:membershipId */
export class UpdateMemberDto {
  /** The version the caller last read (GET members). */
  @IsInt()
  @Min(0)
  version!: number;

  @IsOptional()
  @IsIn(ASSIGNABLE_ROLES)
  role?: AssignableRole;

  /** Branch limit; empty = all branches. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  placeIds?: string[];
}

/** POST /businesses/:id/invites */
export class CreateInviteDto {
  @IsIn(ASSIGNABLE_ROLES)
  role!: AssignableRole;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  placeIds?: string[];
}

/** POST /auth/invite/accept: the same fields as a claim. */
export class AcceptInviteDto {
  @IsString()
  @MaxLength(32)
  code!: string;

  @IsString()
  @MaxLength(40)
  phone!: string;

  /** bcrypt only reads the first 72 bytes. */
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}
