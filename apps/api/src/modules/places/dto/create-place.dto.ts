import { Transform, Type } from 'class-transformer'
import {
  ValidateNested,
  IsEnum,
  IsString,
  IsOptional,
  IsNumber,
  IsLatitude,
  IsLongitude,
  IsBoolean,
  IsObject,
  IsDate,
  Max,
  Min,
  MaxLength,
} from 'class-validator'

import { SetHoursDto } from './hours.dto'
import { LocationFieldsDto } from './location-fields.dto'
import { BuildingLinkFieldsDto } from './building-link-fields.dto'

/**
 * The collector's raw GPS fix (BL2b). Evidence only: the server never
 * uses it as the stored point and never returns it publicly. Read only for
 * clients that send `X-Client-Supports: place-duplicates`.
 */
export class GpsFixDto {
  @IsNumber() @IsLatitude() lat!: number
  @IsNumber() @IsLongitude() lng!: number
  /** Metres of the fix. */
  @IsNumber() @Min(0) @Max(5000) accuracyM!: number
  /** Device time of the fix: ISO string or epoch milliseconds. */
  @Transform(({ value }) =>
    typeof value === 'number' || typeof value === 'string' ? new Date(value) : value,
  )
  @IsDate()
  at!: Date
}

export class CreatePlaceDto extends BuildingLinkFieldsDto {
  /** Structured hours, saved with the place (quick add from the field). */
  @IsOptional()
  @ValidateNested()
  @Type(() => SetHoursDto)
  hours?: SetHoursDto

  /**
   * Set by the staff field tool. The server then records source = FIELD,
   * collectedAt and collectedBy from the token — never from the body.
   */
  @IsOptional() @IsBoolean() fieldCollected?: boolean

  /** The raw GPS fix behind the pin (BL2b); evidence only. */
  @IsOptional()
  @ValidateNested()
  @Type(() => GpsFixDto)
  gpsFix?: GpsFixDto

  /**
   * "It is a different place": skips the 409 `POSSIBLE_DUPLICATE` for
   * clients that send `X-Client-Supports: place-duplicates`.
   */
  @IsOptional() @IsBoolean() confirmNotDuplicate?: boolean

  @IsString()
  name!: string

  /** The place's category (M1.2). Either this or the legacy `type`. */
  @IsOptional() @IsString() categoryId?: string

  /** Legacy (compat): one of the six built-in types; maps to its category. */
  @IsOptional() @IsString() type?: string

  /** Category attribute values by key, checked against the category's definitions. */
  @IsOptional() @IsObject() attributes?: Record<string, unknown>

  /**
   * The place's area (M1.3). Normally set from the point; an explicit one
   * is taken when the point is inside some area, or from an ADMIN anywhere.
   */
  @IsOptional() @IsString() areaId?: string

  @IsNumber()
  @IsLatitude()
  lat!: number

  @IsNumber()
  @IsLongitude()
  lng!: number

  @IsOptional() @IsString() nameAr?: string
  @IsOptional() @IsString() address?: string
  @IsOptional() @IsString() addressAr?: string
  @IsOptional() @IsString() district?: string
  @IsOptional() @IsString() phone?: string
  @IsOptional() @IsString() whatsapp?: string
  @IsOptional() @IsString() instagram?: string
  @IsOptional() @IsString() facebook?: string
  @IsOptional() @IsString() coverImage?: string
  @IsOptional() @IsString() openHours?: string
  @IsOptional() @IsString() closingDay?: string
  @IsOptional() @IsString() wifiSsid?: string
  @IsOptional() @IsBoolean() acceptsCards?: boolean
  /** What the place sells or does, free text; searched (search.ts). */
  @IsOptional() @IsString() @MaxLength(300) offerings?: string
  @IsOptional() @IsString() entryStatus?: string
  @IsOptional() @IsString() crowdStatus?: string
  @IsOptional() @IsString() notes?: string

  // Legacy type-specific columns (compat for installed apps and the old admin
  // forms): mapped onto `attributes` for the place's category, never stored
  // directly. Kept until the columns are dropped after M3.

  // Restaurant
  @IsOptional() @IsString() cuisineType?: string
  @IsOptional() @IsString() avgMealPrice?: string
  @IsOptional() @IsBoolean() hasDelivery?: boolean
  @IsOptional() @IsBoolean() hasTableReservation?: boolean
  @IsOptional() @IsBoolean() hasOutdoorSeating?: boolean
  @IsOptional() @IsString() menuUrl?: string

  // Cafe
  @IsOptional() @IsString() cafeType?: string
  @IsOptional() @IsString() avgOrderPrice?: string
  @IsOptional() @IsBoolean() hasFreeWifi?: boolean
  @IsOptional() @IsBoolean() suitableForWork?: boolean
  @IsOptional() @IsBoolean() hasChargingSpots?: boolean
  @IsOptional() @IsString() noiseLevel?: string

  // Pharmacy
  @IsOptional() @IsString() pharmacistName?: string
  @IsOptional() @IsBoolean() isOpen24Hours?: boolean
  @IsOptional() @IsBoolean() hasBloodPressure?: boolean
  @IsOptional() @IsBoolean() hasBloodSugar?: boolean
  @IsOptional() @IsBoolean() hasLabTests?: boolean
  @IsOptional() @IsBoolean() hasCosmeticsSection?: boolean
  @IsOptional() @IsBoolean() acceptsInsurance?: boolean
  @IsOptional() @IsString() insuranceTypes?: string

  // Clinic
  @IsOptional() @IsString() specialty?: string
  @IsOptional() @IsString() doctorName?: string
  @IsOptional() @IsString() doctorTitle?: string
  @IsOptional() @IsString() consultationFee?: string
  @IsOptional() @IsBoolean() hasOnlineBooking?: boolean
  @IsOptional() @IsBoolean() acceptsClinicInsurance?: boolean
  @IsOptional() @IsString() clinicInsuranceTypes?: string
  @IsOptional() @IsString() attendanceDays?: string
  @IsOptional() @IsBoolean() hasMultipleDoctors?: boolean

  // Barbershop
  @IsOptional() @IsString() barbershopType?: string
  @IsOptional() @IsString() chairCount?: string
  @IsOptional() @IsString() services?: string
  @IsOptional() @IsBoolean() hasBooking?: boolean
  @IsOptional() @IsBoolean() acceptsWalkIn?: boolean
  @IsOptional() @IsString() avgWaitTime?: string
  @IsOptional() @IsString() priceRange?: string

  // Gym
  @IsOptional() @IsString() gymType?: string
  @IsOptional() @IsString() activities?: string
  @IsOptional() @IsBoolean() hasPersonalTrainer?: boolean
  @IsOptional() @IsBoolean() hasPool?: boolean
  @IsOptional() @IsBoolean() hasSauna?: boolean
  @IsOptional() @IsBoolean() hasLockers?: boolean
  @IsOptional() @IsBoolean() hasCafeteria?: boolean
  @IsOptional() @IsBoolean() hasParking?: boolean
  @IsOptional() @IsString() subscriptionSystems?: string
  @IsOptional() @IsString() monthlyPriceRange?: string
}
