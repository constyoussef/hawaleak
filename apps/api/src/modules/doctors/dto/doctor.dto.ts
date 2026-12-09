import { PartialType, PickType } from '@nestjs/mapped-types'
import { DoctorTitle, Specialty } from '@hawaleak/types'
import { Transform, Type } from 'class-transformer'
import {
  Matches,
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
import { HoursRowDto } from '../../places/dto/hours.dto'

/** A practice's fee, booking and weekly hours. */
export class PracticeInputDto {
  /** Whole EGP; null clears it. */
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(100000)
  fee?: number | null

  @IsOptional()
  @IsBoolean()
  bookingByPhone?: boolean

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(30)
  bookingPhone?: string | null

  /** Replaces the practice's weekly hours when sent. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(42)
  @ValidateNested({ each: true })
  @Type(() => HoursRowDto)
  hours?: HoursRowDto[]
}

export class CreatePracticeDto extends PracticeInputDto {
  @IsString()
  placeId!: string
}

export class CreateDoctorDto {
  @IsString()
  @MaxLength(120)
  name!: string

  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameAr?: string

  @IsOptional()
  @IsEnum(DoctorTitle)
  title?: DoctorTitle

  @IsEnum(Specialty)
  specialty!: Specialty

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string

  /** Asks the server to record source/collector from the token. */
  @IsOptional()
  @IsBoolean()
  fieldCollected?: boolean

  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePracticeDto)
  practice?: CreatePracticeDto
}

export class UpdateDoctorDto extends PartialType(
  PickType(CreateDoctorDto, [
    'name',
    'nameAr',
    'title',
    'specialty',
    'notes',
  ] as const),
) {}

/** Query strings arrive as text: "true"/"false" must become real booleans. */
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value

export class DoctorListQueryDto {
  /** Area slug (M1.3); defaults to the legacy pilot area. Non-LIVE areas: staff only. */
  @IsOptional()
  @Matches(/^[a-z][a-z0-9-]{1,39}$/)
  area?: string

  @IsOptional()
  @IsEnum(Specialty)
  specialty?: Specialty

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  today?: boolean

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(60)
  q?: string

  @IsOptional()
  @IsString()
  placeId?: string

  // lat and lng come together: if either is sent, both are validated (and required).
  @ValidateIf(
    (o: DoctorListQueryDto) => o.lat !== undefined || o.lng !== undefined,
  )
  @Type(() => Number)
  @IsLatitude()
  lat?: number

  @ValidateIf(
    (o: DoctorListQueryDto) => o.lat !== undefined || o.lng !== undefined,
  )
  @Type(() => Number)
  @IsLongitude()
  lng?: number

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
