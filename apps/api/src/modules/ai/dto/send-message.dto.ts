import { Transform, Type, plainToInstance } from 'class-transformer'
import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
  validateSync,
} from 'class-validator'
import type { AiLocationContext } from '@hawaleak/types'
import { aiError } from '../ai-error'

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

export class ClientContextDto {
  @IsIn(['ar', 'en'])
  locale!: 'ar' | 'en'

  /** Same format as the X-App-Version header: `<native>+<js build>`. */
  @IsString()
  @MaxLength(32)
  @Matches(/^[^+\s]+\+\d{1,9}$/)
  appVersion!: string
}

/** Shape of the location the app may send. The rules live in location-and-search.md. */
export class LocationContextDto {
  @IsIn(['gps', 'area', 'none'])
  mode!: 'gps' | 'area' | 'none'

  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number

  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number

  /** The AI service requires it for gps (an unreadable location would silently become "none"). */
  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsNumber()
  @Min(0)
  @Max(100_000)
  accuracyM?: number

  @ValidateIf((o: LocationContextDto) => o.mode === 'gps')
  @IsISO8601({ strict: true })
  capturedAt?: string

  /** Same pattern as the Area slug in the existing public DTOs. */
  @ValidateIf((o: LocationContextDto) => o.mode === 'area')
  @Matches(/^[a-z][a-z0-9-]{1,39}$/)
  areaSlug?: string
}

export class SendMessageDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text!: string

  /**
   * Kept as a plain object here and validated by `parseLocation()`, so a bad
   * location answers 400 AI_LOCATION_INVALID instead of the generic list of
   * validation messages.
   */
  @IsOptional()
  @IsObject()
  location?: Record<string, unknown>

  @IsOptional()
  @ValidateNested()
  @Type(() => ClientContextDto)
  clientContext?: ClientContextDto
}

const GPS_MAX_AGE_MS = 10 * 60_000
const GPS_MAX_FUTURE_MS = 60_000

const invalid = (why: string) =>
  aiError(400, 'AI_LOCATION_INVALID', `The location is not valid (${why})`)

/**
 * Validates the raw `location` and returns only the fields of its mode, so a
 * stray field can never reach the AI service. No location means `none`.
 */
export function parseLocation(
  raw: Record<string, unknown> | undefined,
  now: number = Date.now(),
): AiLocationContext {
  if (raw === undefined) return { mode: 'none' }
  const dto = plainToInstance(LocationContextDto, raw)
  const errors = validateSync(dto, {
    whitelist: true,
    forbidUnknownValues: true,
  })
  if (errors.length) throw invalid(errors.map((e) => e.property).join(', '))
  // Fields that do not belong to the mode are refused, not dropped: a client bug should be visible.
  const allowed: Record<string, readonly string[]> = {
    gps: ['mode', 'lat', 'lng', 'accuracyM', 'capturedAt'],
    area: ['mode', 'areaSlug'],
    none: ['mode'],
  }
  const extra = Object.keys(raw).filter((k) => !allowed[dto.mode].includes(k))
  if (extra.length) throw invalid(`unexpected ${extra.join(', ')}`)
  if (dto.mode === 'none') return { mode: 'none' }
  if (dto.mode === 'area') return { mode: 'area', areaSlug: dto.areaSlug! }
  const at = Date.parse(dto.capturedAt!)
  if (
    Number.isNaN(at) ||
    at < now - GPS_MAX_AGE_MS ||
    at > now + GPS_MAX_FUTURE_MS
  )
    throw invalid('capturedAt')
  return {
    mode: 'gps',
    lat: dto.lat!,
    lng: dto.lng!,
    accuracyM: dto.accuracyM!,
    capturedAt: new Date(at).toISOString(),
  }
}
