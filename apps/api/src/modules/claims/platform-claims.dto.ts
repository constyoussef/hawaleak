import { ClaimStatus } from '@prisma/client'
import { Transform, Type } from 'class-transformer'
import { IsIn, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

export const REVIEW_KINDS = ['claim', 'draft'] as const
export type ReviewKind = (typeof REVIEW_KINDS)[number]

export const DEFAULT_REVIEW_LIMIT = 50
export const MAX_REVIEW_LIMIT = 100

/** GET /platform/claims */
export class ReviewListQueryDto {
  @IsOptional()
  @IsIn(REVIEW_KINDS)
  kind?: ReviewKind

  /** Default: every open status (PENDING, UNDER_REVIEW, MORE_INFO_REQUIRED). */
  @IsOptional()
  @IsEnum(ClaimStatus)
  status?: ClaimStatus

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  cursor?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_REVIEW_LIMIT)
  limit?: number
}

/** POST /platform/claims/:id/more-info */
export class MoreInfoDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  text!: string
}

export const PHONE_RESULTS = ['CONFIRMED', 'NO_ANSWER', 'DENIED'] as const

/** POST /platform/claims/:id/phone-check */
export class PhoneCheckDto {
  @IsIn(PHONE_RESULTS)
  result!: (typeof PHONE_RESULTS)[number]

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string
}

/** POST /platform/claims/:id/approve */
export class ApproveClaimDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string
}

/** POST /platform/claims/:id/reject */
export class RejectClaimDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string

  /** D5: the existing place a draft duplicates; the owner claims that one instead. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  duplicateOfPlaceId?: string
}
