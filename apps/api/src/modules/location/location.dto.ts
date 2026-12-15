import { EvidenceKind, EvidenceStatus } from '@prisma/client'
import { Transform, Type } from 'class-transformer'
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

export const DEFAULT_QUEUE_LIMIT = 50
export const MAX_QUEUE_LIMIT = 100

/** GET /platform/location/queue */
export class LocationQueueQueryDto {
  /** Default PENDING. */
  @IsOptional()
  @IsEnum(EvidenceStatus)
  status?: EvidenceStatus

  @IsOptional()
  @IsEnum(EvidenceKind)
  kind?: EvidenceKind

  /** An area id. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  area?: string

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  cursor?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QUEUE_LIMIT)
  limit?: number
}

/** POST /platform/location/evidence/:id/accept */
export class AcceptEvidenceDto {
  /** Write the evidence's proposal to the place, building or entrance. */
  @IsBoolean()
  apply!: boolean

  /** Mark the location VERIFIED by the reviewer, now. */
  @IsBoolean()
  verify!: boolean

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string
}

/** reject, dispute: a reason is required. */
export class ReasonDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string
}

/** POST /platform/location/:targetType/:id/resolve */
export class ResolveDisputeDto extends ReasonDto {
  /** true: the location is VERIFIED; false: back to UNVERIFIED. */
  @IsBoolean()
  verify!: boolean
}
