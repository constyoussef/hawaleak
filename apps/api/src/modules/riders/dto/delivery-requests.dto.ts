import { Transform, Type } from 'class-transformer'
import {
  IsIn,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'
import { DELIVERY_REQUEST_STATUSES } from '@hawaleak/types'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

/** A header `Idempotency-Key`: 8 to 128 visible characters. */
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:\-]{8,128}$/

export class DropoffDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label!: string

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat!: number

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng!: number

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  addressText?: string

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  note?: string
}

export class RecipientDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string

  /** Normalised in the service (Egyptian mobile). */
  @Transform(trim)
  @IsString()
  @MinLength(7)
  @MaxLength(24)
  phone!: string
}

export class CargoDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  description!: string

  @IsOptional()
  @IsIn(['SMALL', 'MEDIUM', 'LARGE'])
  sizeClass?: 'SMALL' | 'MEDIUM' | 'LARGE'
}

/** POST /businesses/:businessId/deliveries */
export class BusinessDeliveryCreateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  placeId!: string

  @ValidateNested()
  @Type(() => DropoffDto)
  dropoff!: DropoffDto

  @ValidateNested()
  @Type(() => RecipientDto)
  recipient!: RecipientDto

  @ValidateNested()
  @Type(() => CargoDto)
  cargo!: CargoDto

  @IsOptional()
  @IsIn(['CUSTOMER_CASH', 'BUSINESS'])
  feePayer?: 'CUSTOMER_CASH' | 'BUSINESS'

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  goodsCashPiasters?: number
}

/** POST /platform/delivery/requests */
export class AdminDeliveryCreateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  pickupPlaceId!: string

  @ValidateNested()
  @Type(() => DropoffDto)
  dropoff!: DropoffDto

  @ValidateNested()
  @Type(() => RecipientDto)
  recipient!: RecipientDto

  @ValidateNested()
  @Type(() => CargoDto)
  cargo!: CargoDto
}

/** GET /businesses/:businessId/deliveries/quote */
export class DeliveryQuoteQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  placeId!: string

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

/** A reason that is always required and is kept in the history. */
export class DeliveryReasonDto {
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string
}

/** POST /platform/delivery/requests/:id/offer */
export class AdminDeliveryOfferDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  riderId!: string
}

/** POST /platform/delivery/requests/:id/assign and /reassign: the rider and the required reason. */
export class AdminDeliveryAssignDto extends DeliveryReasonDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  riderId!: string
}

class ListPageDto {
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

/** GET /businesses/:businessId/deliveries */
export class BusinessDeliveryListQueryDto extends ListPageDto {
  @IsOptional()
  @IsIn(DELIVERY_REQUEST_STATUSES)
  status?: (typeof DELIVERY_REQUEST_STATUSES)[number]

  @IsOptional()
  @IsString()
  @MaxLength(64)
  placeId?: string

  @IsOptional()
  @IsISO8601()
  from?: string

  @IsOptional()
  @IsISO8601()
  to?: string
}

/** GET /platform/delivery/requests */
export class AdminDeliveryListQueryDto extends BusinessDeliveryListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  businessId?: string

  @IsOptional()
  @IsString()
  @MaxLength(64)
  riderId?: string
}

/** POST /rider/tasks/:id/release */
export class RiderReleaseDto extends DeliveryReasonDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{8,64}$/)
  clientEventId!: string
}

