import { OmitType, PartialType } from '@nestjs/mapped-types'
import { Transform, Type } from 'class-transformer'
import {
  IsBoolean,
  IsEnum,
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
  MinLength,
} from 'class-validator'
import { EntranceKind, UnitKind } from '@prisma/client'
import { LocationText } from '../../places/dto/location-fields.dto'

/** Trimmed; a missing value stays missing (the column is NOT NULL, default ''). */
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

/** A GPS fix's accuracy, as on places (input only). */
class PinInputDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5000)
  accuracyM?: number

  /** Set by the staff field tool; with `accuracyM` the pin is FIELD_GPS. */
  @IsOptional() @IsBoolean() fieldCollected?: boolean
}

export class CreateBuildingDto extends PinInputDto {
  @IsLatitude() lat!: number
  @IsLongitude() lng!: number

  /** Normally set from the point; same rule as a place's `areaId`. */
  @IsOptional() @IsString() areaId?: string

  @LocationText(120) name?: string | null
  @LocationText(120) nameAr?: string | null
  @LocationText(120) street?: string | null
  @LocationText(120) streetAr?: string | null
  /** Text, not a number: "12 أ", "ع 5". */
  @LocationText(20) buildingNumber?: string | null
  @LocationText(120) district?: string | null
  @LocationText(120) landmark?: string | null
  @LocationText(120) landmarkAr?: string | null

  @IsOptional() @IsInt() @Min(0) @Max(200) floorsAbove?: number | null
  @IsOptional() @IsInt() @Min(0) @Max(10) floorsBelow?: number | null

  /** "This is a different building": skip the nearby-buildings 409. */
  @IsOptional() @IsBoolean() confirmNew?: boolean
}

export class UpdateBuildingDto extends PartialType(
  OmitType(CreateBuildingDto, ['confirmNew', 'areaId'] as const),
) {}

export class BuildingNearbyQueryDto {
  @Type(() => Number) @IsLatitude() lat!: number
  @Type(() => Number) @IsLongitude() lng!: number

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(5)
  @Max(100)
  radiusM: number = 25
}

export class BuildingListQueryDto {
  /** Area slug. */
  @IsOptional() @Matches(/^[a-z][a-z0-9-]{1,39}$/) area?: string
  @IsOptional() @IsString() @MaxLength(80) q?: string
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize: number = 20
  /** Staff finding an archived building to restore it. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeArchived: boolean = false
}

export class CreateEntranceDto extends PinInputDto {
  @IsLatitude() lat!: number
  @IsLongitude() lng!: number
  @IsOptional() @IsEnum(EntranceKind) kind?: EntranceKind
  @LocationText(300) description?: string | null
  @LocationText(300) descriptionAr?: string | null
  /** Making it primary clears the flag on the building's other entrances. */
  @IsOptional() @IsBoolean() isPrimary?: boolean
  /** Omit or null = unknown. */
  @IsOptional() @IsBoolean() stepFree?: boolean | null
}

export class UpdateEntranceDto extends PartialType(CreateEntranceDto) {}

export class CreateFloorDto {
  /** 0 ground, -1 basement, 1 first … */
  @Type(() => Number) @IsInt() @Min(-5) @Max(60) level!: number
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(40) label?: string
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(40) labelAr?: string
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1000) sort?: number
}

export class UpdateFloorDto extends PartialType(CreateFloorDto) {}

export class CreateUnitDto {
  /** "شقة 5", "محل 3". */
  @Transform(trimmed) @IsString() @MinLength(1) @MaxLength(40) label!: string
  @IsOptional() @IsEnum(UnitKind) kind?: UnitKind
}

export class UpdateUnitDto extends PartialType(CreateUnitDto) {}
