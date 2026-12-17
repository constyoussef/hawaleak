import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator'

/** Parameter type that hides the DTO class from Nest's global pipe (see `ToolValidationPipe`). */
export type Input<T> = T

/** Same pattern as `PlaceTypeFilter.category` and `BrowseQueryDto.area`. */
export const SLUG_PATTERN = /^[a-z][a-z0-9-]{1,39}$/
/** `Place.id` is a cuid. */
export const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{10,40}$/

/**
 * Tool input classes (docs/architecture/hawaleak-ai/tool-contracts.md §4-§7).
 * Same names, types and limits as the public DTOs, without the legacy `type`
 * field and the category attribute filters. JSON bodies: numbers must be
 * numbers (no `@Type` coercion), `null` is treated as absent by
 * `ToolValidationPipe`.
 */
export class PlacesSearchToolDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string

  @IsOptional()
  @Matches(SLUG_PATTERN)
  category?: string

  @IsOptional()
  @Matches(SLUG_PATTERN)
  area?: string

  // lat and lng come together: if either is sent, both are validated.
  @ValidateIf((o: PlacesSearchToolDto) => o.lat !== undefined || o.lng !== undefined)
  @IsNumber()
  @IsLatitude()
  lat?: number

  @ValidateIf((o: PlacesSearchToolDto) => o.lat !== undefined || o.lng !== undefined)
  @IsNumber()
  @IsLongitude()
  lng?: number

  @IsOptional()
  @IsBoolean()
  openNow?: boolean

  @IsOptional()
  @IsBoolean()
  open24h?: boolean

  @IsOptional()
  @IsBoolean()
  delivery?: boolean

  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize: number = 10
}

export class PlacesNearbyToolDto {
  @IsNumber()
  @IsLatitude()
  lat!: number

  @IsNumber()
  @IsLongitude()
  lng!: number

  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(50)
  radiusKm: number = 5

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10

  @IsOptional()
  @Matches(SLUG_PATTERN)
  category?: string
}

export class PlaceDetailsToolDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @Matches(PLACE_ID_PATTERN, { each: true })
  ids!: string[]
}

/** No fields: `{}` only. */
export class CategoriesListToolDto {}

export class AreasResolveToolDto {
  @ValidateIf((o: AreasResolveToolDto) => o.lat !== undefined || o.lng !== undefined)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number

  @ValidateIf((o: AreasResolveToolDto) => o.lat !== undefined || o.lng !== undefined)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number
}
