import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator'
import { USAGE_MAX_EVENTS_PER_REQUEST } from '@hawaleak/types'

/**
 * `events` is checked only as "an array of at most 50": each item is
 * checked one by one in the service, so one bad item never costs the rest.
 */
export class UsageEventsDto {
  @IsUUID() installId!: string
  @IsArray() @ArrayMaxSize(USAGE_MAX_EVENTS_PER_REQUEST) events!: unknown[]
}

/**
 * No `installId` here, and the global ValidationPipe has `whitelist: true`,
 * so a client that sends one gets it stripped before the service sees it.
 */
export class UsageSearchDto {
  @IsString() @MaxLength(300) query!: string
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000) resultCount!: number
  @IsOptional() @IsString() @MaxLength(40) areaId?: string
}

export class UsageSummaryQueryDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string
  @IsOptional() @IsString() @MaxLength(40) areaId?: string
}
