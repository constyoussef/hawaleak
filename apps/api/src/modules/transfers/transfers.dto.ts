import { TransferStatus } from '@prisma/client'
import { Transform, Type } from 'class-transformer'
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

export const DEFAULT_TRANSFER_LIMIT = 50
export const MAX_TRANSFER_LIMIT = 100

/** POST /businesses/:id/transfer */
export class CreateTransferDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  toPhone!: string

  /** Default true: the previous Owner stays as Business Admin. */
  @IsOptional()
  @IsBoolean()
  previousOwnerStays?: boolean
}

/** A reason that is required (object, cancel, decide). */
export class ReasonDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string
}

/** POST /platform/transfers */
export class PlatformCreateTransferDto extends ReasonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  businessId!: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  toPhone!: string

  @IsOptional()
  @IsBoolean()
  previousOwnerStays?: boolean
}

export const DECISIONS = ['COMPLETE', 'CANCEL'] as const

/** POST /platform/transfers/:id/decide */
export class DecideTransferDto extends ReasonDto {
  @IsIn(DECISIONS)
  outcome!: (typeof DECISIONS)[number]
}

/** GET /platform/transfers */
export class TransferListQueryDto {
  /** Default: every open status (REQUESTED, ACCEPTED, DISPUTED). */
  @IsOptional()
  @IsEnum(TransferStatus)
  status?: TransferStatus

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  cursor?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TRANSFER_LIMIT)
  limit?: number
}
