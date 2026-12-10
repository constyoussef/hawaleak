import { BranchStatus, BusinessRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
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

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Body of every hide, unhide, archive, suspend, lift and restore route. */
export class BusinessVersionDto {
  /** The business version the caller last read (`businessVersion`); a stale one gives 409. */
  @IsInt()
  @Min(0)
  version!: number;
}

/** A change with an optional reason (3-500 characters once trimmed). */
export class OptionalReasonDto extends BusinessVersionDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(3, 500)
  reason?: string;
}

/** A change that must say why (platform suspend, archive and hide). */
export class RequiredReasonDto extends BusinessVersionDto {
  @Transform(trim)
  @IsString()
  @Length(3, 500)
  reason!: string;
}

/** The branch states a caller may ask for (DRAFT is never a target). */
export const SETTABLE_BRANCH_STATUSES = [
  BranchStatus.ACTIVE,
  BranchStatus.TEMPORARILY_CLOSED,
  BranchStatus.INACTIVE,
] as const;
export type SettableBranchStatus = (typeof SETTABLE_BRANCH_STATUSES)[number];

/** PATCH .../branches/:placeId/status */
export class BranchStatusDto {
  @IsIn(SETTABLE_BRANCH_STATUSES)
  status!: SettableBranchStatus;

  /** Required for TEMPORARILY_CLOSED: in the future, at most 180 days ahead. */
  @IsOptional()
  @IsISO8601()
  reopensAt?: string;
}
