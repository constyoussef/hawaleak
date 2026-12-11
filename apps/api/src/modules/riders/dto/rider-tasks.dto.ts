import { Type } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator'
import { RIDER_EVENT_TYPES, type RiderEventType } from '@hawaleak/types'

/** PUT /rider/me/availability */
export class RiderAvailabilityDto {
  @IsBoolean()
  available!: boolean
}

/** POST /rider/tasks/:id/events */
export class RiderTaskEventDto {
  @IsIn(RIDER_EVENT_TYPES)
  type!: RiderEventType

  /** A UUID or any short token of letters, digits, `-` and `_`. */
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{8,64}$/)
  clientEventId!: string

  /** ISO 8601 with a time; the service also rejects absurd values. */
  @IsISO8601({ strict: true })
  @MaxLength(40)
  deviceAt!: string

  /** Required for FAILED; kept as the history note otherwise. */
  @ValidateIf((o: RiderTaskEventDto) => o.type === 'FAILED' || o.reason !== undefined)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string
}

/** GET /rider/history */
export class RiderHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize: number = 20
}
