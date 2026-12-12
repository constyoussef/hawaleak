import { Transform, Type } from 'class-transformer'
import { IsISO8601, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator'

const STATUSES = [
  'CREATED', 'SEARCHING_RIDER', 'ASSIGNED', 'UNASSIGNABLE', 'AT_PICKUP', 'PICKED_UP',
  'AT_DROPOFF', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED',
] as const

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

/** POST /platform/delivery/tasks. A label and a point only: no recipient data (roadmap Q5). */
export class AdminTaskCreateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  pickupPlaceId!: string

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  dropoffLabel!: string

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  dropoffLat!: number

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  dropoffLng!: number
}

/** POST /platform/delivery/tasks/:id/assign */
export class AdminTaskAssignDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  riderId!: string
}

/** POST /platform/delivery/tasks/:id/cancel: a reason is always required. */
export class AdminTaskCancelDto {
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string
}

/** POST /platform/delivery/tasks/:id/returned */
export class AdminTaskReturnedDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  note?: string
}

/** GET /platform/delivery/tasks */
export class AdminTaskListQueryDto {
  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number]

  @IsOptional()
  @IsString()
  @MaxLength(64)
  riderId?: string

  /** Created on or after this day (ISO 8601 date or time). */
  @IsOptional()
  @IsISO8601()
  from?: string

  /** Created before the end of this day (ISO 8601 date or time). */
  @IsOptional()
  @IsISO8601()
  to?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20
}
