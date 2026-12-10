import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import { ClaimEvidenceDto } from '../../claims/claimant-claims.dto'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

/** GET /businesses/duplicates */
export class DuplicatesQueryDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  nameAr?: string

  /** Also matches places anywhere that list this phone. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  phone?: string
}

/** POST /businesses */
export class CreateDraftDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  nameAr?: string

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  primaryCategoryId!: string

  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number

  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  phone!: string

  /** The ids of the matches the user was shown and dismissed. */
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  notDuplicateOf!: string[]
}

/** POST /businesses/:id/submit: the same evidence as an online claim. */
export class SubmitDraftDto extends ClaimEvidenceDto {}
