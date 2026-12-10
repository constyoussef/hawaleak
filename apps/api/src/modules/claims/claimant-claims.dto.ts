import { Transform, Type } from 'class-transformer'
import {
  IsDate,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

export class EvidenceUploadDto {
  /** Bounds are checked by the storage service (1 byte to 8 MB). */
  @IsInt()
  sizeBytes!: number
}

/** The photo evidence and note shared by online claims and draft submissions. */
export class ClaimEvidenceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  photoKey!: string

  @IsNumber()
  @Min(-90)
  @Max(90)
  photoLat!: number

  @IsNumber()
  @Min(-180)
  @Max(180)
  photoLng!: number

  @IsNumber()
  @Min(0)
  @Max(10000)
  photoAccuracyM!: number

  @Type(() => Date)
  @IsDate()
  photoTakenAt!: Date

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string
}

export class SubmitClaimDto extends ClaimEvidenceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  placeId!: string
}

/**
 * The claimant's reply to a "more information" request. The photo fields
 * come together or not at all; the check lives in the service.
 */
export class AnswerClaimDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  photoKey?: string

  @ValidateIf((o: AnswerClaimDto) => o.photoLat !== undefined)
  @IsNumber()
  @Min(-90)
  @Max(90)
  photoLat?: number

  @ValidateIf((o: AnswerClaimDto) => o.photoLng !== undefined)
  @IsNumber()
  @Min(-180)
  @Max(180)
  photoLng?: number

  @ValidateIf((o: AnswerClaimDto) => o.photoAccuracyM !== undefined)
  @IsNumber()
  @Min(0)
  @Max(10000)
  photoAccuracyM?: number

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  photoTakenAt?: Date
}
