import { PlanItemStatus, PlanMetric, PlanSection } from '@prisma/client'
import { Transform } from 'class-transformer'
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator'
import { PLAN_NOTE_MAX, PLAN_OWNER_MAX, PLAN_TITLE_MAX } from '@hawaleak/types'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)
/** An empty string clears an optional text field. */
const blankToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value
  const v = value.trim()
  return v === '' ? null : v
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

// `@IsOptional()` skips the other checks for null and undefined, so null clears a field.

/** POST /platform/plan */
export class CreatePlanItemDto {
  @IsEnum(PlanSection) section!: PlanSection

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(PLAN_TITLE_MAX) titleAr!: string
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(PLAN_TITLE_MAX) titleEn!: string

  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(PLAN_OWNER_MAX) owner?: string | null

  /** `YYYY-MM-DD`; the service also rejects days that do not exist. */
  @IsOptional() @Transform(blankToNull) @Matches(DAY) dueDate?: string | null

  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(PLAN_NOTE_MAX) note?: string | null

  @IsOptional() @IsEnum(PlanMetric) metric?: PlanMetric | null
}

/** PATCH /platform/plan/:id */
export class UpdatePlanItemDto {
  @IsOptional() @IsEnum(PlanItemStatus) status?: PlanItemStatus

  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(PLAN_TITLE_MAX) titleAr?: string
  @IsOptional() @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(PLAN_TITLE_MAX) titleEn?: string

  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(PLAN_OWNER_MAX) owner?: string | null

  @IsOptional() @Transform(blankToNull) @Matches(DAY) dueDate?: string | null

  @IsOptional() @Transform(blankToNull) @IsString() @MaxLength(PLAN_NOTE_MAX) note?: string | null

  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) sortOrder?: number
}
