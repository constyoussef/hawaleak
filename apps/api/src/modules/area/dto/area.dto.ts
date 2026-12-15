import { Transform, Type } from 'class-transformer'
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'
import { AreaStatus } from '@prisma/client'

/** Trimmed; blank clears (null). */
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value

const SLUG = /^[a-z][a-z0-9-]{1,39}$/

class AreaFields {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) slugAr?: string
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) nameAr?: string
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) nameEn?: string
  /** Optional administrative names (BL1.4); blank clears. */
  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(60) governorateAr?: string | null
  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(60) governorateEn?: string | null
  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(60) cityAr?: string | null
  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(60) cityEn?: string | null
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) lat?: number
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number
  /** A town, not a governorate. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  @Max(50)
  radiusKm?: number
  @IsOptional() @IsEnum(AreaStatus) status?: AreaStatus
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sort?: number
}

export class CreateAreaDto extends AreaFields {
  /** Latin, unique; immutable (URLs and `?area=` use it). */
  @Matches(SLUG, {
    message: 'slug must be lowercase latin letters, digits or dashes',
  })
  slug!: string
  @IsString() @MinLength(1) @MaxLength(40) declare slugAr: string
  @IsString() @MinLength(1) @MaxLength(60) declare nameAr: string
  @IsString() @MinLength(1) @MaxLength(60) declare nameEn: string
  @Type(() => Number) @IsNumber() @Min(-90) @Max(90) declare lat: number
  @Type(() => Number) @IsNumber() @Min(-180) @Max(180) declare lng: number
  @Type(() => Number) @IsNumber() @Min(0.5) @Max(50) declare radiusKm: number
}

/** The slug never changes. */
export class UpdateAreaDto extends AreaFields {}

export class ResolveAreaDto {
  @Type(() => Number) @IsNumber() @Min(-90) @Max(90) lat!: number
  @Type(() => Number) @IsNumber() @Min(-180) @Max(180) lng!: number
}
