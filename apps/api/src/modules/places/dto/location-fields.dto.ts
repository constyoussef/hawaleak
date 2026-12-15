import { applyDecorators } from '@nestjs/common'
import { Transform, Type } from 'class-transformer'
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator'

/** Trimmed; an empty (or blank) string means "clear it" (null). */
export const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value

/** An optional free-text location field of at most `max` characters. */
export const LocationText = (max: number) =>
  applyDecorators(
    IsOptional(),
    Transform(blankToNull),
    IsString(),
    MaxLength(max),
  )

/**
 * The structured address and access text (ADR-052, BL1.4). The pin
 * provenance and trust columns (`locationSource`, `locationStatus`,
 * `locationVerified*`, `locationVersion`) are deliberately not here: the
 * server sets them, and the whitelist strips them from any body.
 */
export class LocationFieldsDto {
  @LocationText(120) street?: string | null
  @LocationText(120) streetAr?: string | null
  /** Text, not a number: "12 أ", "ع 5". */
  @LocationText(20) buildingNumber?: string | null
  @LocationText(120) landmark?: string | null
  @LocationText(120) landmarkAr?: string | null
  @LocationText(300) accessNotes?: string | null
  @LocationText(300) accessNotesAr?: string | null

  /**
   * Metres of the GPS fix behind lat/lng. Input only: stored as
   * `locationAccuracyM` when the point is written.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5000)
  accuracyM?: number
}
