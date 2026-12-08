import { Type } from 'class-transformer';
import {
  ValidateNested,
  IsEnum,
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  MaxLength,
} from 'class-validator';

import { SetHoursDto } from './hours.dto';

export class CreatePlaceDto {
  /** Structured hours, saved with the place (quick add from the field). */
  @IsOptional()
  @ValidateNested()
  @Type(() => SetHoursDto)
  hours?: SetHoursDto;

  /**
   * Set by the staff field tool. The server then records source = FIELD,
   * collectedAt and collectedBy from the token — never from the body.
   */
  @IsOptional() @IsBoolean() fieldCollected?: boolean;

  @IsString()
  name!: string;

  @IsString()
  type!: string;

  @IsNumber()
  lat!: number;

  @IsNumber()
  lng!: number;

  @IsOptional() @IsString() nameAr?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() addressAr?: string;
  @IsOptional() @IsString() district?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() whatsapp?: string;
  @IsOptional() @IsString() instagram?: string;
  @IsOptional() @IsString() facebook?: string;
  @IsOptional() @IsString() coverImage?: string;
  @IsOptional() @IsString() openHours?: string;
  @IsOptional() @IsString() closingDay?: string;
  @IsOptional() @IsString() wifiSsid?: string;
  @IsOptional() @IsBoolean() acceptsCards?: boolean;
  /** What the place sells or does, free text; searched (search.ts). */
  @IsOptional() @IsString() @MaxLength(300) offerings?: string;
  @IsOptional() @IsString() entryStatus?: string;
  @IsOptional() @IsString() crowdStatus?: string;
  @IsOptional() @IsString() notes?: string;

  // Restaurant
  @IsOptional() @IsString() cuisineType?: string;
  @IsOptional() @IsString() avgMealPrice?: string;
  @IsOptional() @IsBoolean() hasDelivery?: boolean;
  @IsOptional() @IsBoolean() hasTableReservation?: boolean;
  @IsOptional() @IsBoolean() hasOutdoorSeating?: boolean;
  @IsOptional() @IsString() menuUrl?: string;

  // Cafe
  @IsOptional() @IsString() cafeType?: string;
  @IsOptional() @IsString() avgOrderPrice?: string;
  @IsOptional() @IsBoolean() hasFreeWifi?: boolean;
  @IsOptional() @IsBoolean() suitableForWork?: boolean;
  @IsOptional() @IsBoolean() hasChargingSpots?: boolean;
  @IsOptional() @IsString() noiseLevel?: string;

  // Pharmacy
  @IsOptional() @IsString() pharmacistName?: string;
  @IsOptional() @IsBoolean() isOpen24Hours?: boolean;
  @IsOptional() @IsBoolean() hasBloodPressure?: boolean;
  @IsOptional() @IsBoolean() hasBloodSugar?: boolean;
  @IsOptional() @IsBoolean() hasLabTests?: boolean;
  @IsOptional() @IsBoolean() hasCosmeticsSection?: boolean;
  @IsOptional() @IsBoolean() acceptsInsurance?: boolean;
  @IsOptional() @IsString() insuranceTypes?: string;

  // Clinic
  @IsOptional() @IsString() specialty?: string;
  @IsOptional() @IsString() doctorName?: string;
  @IsOptional() @IsString() doctorTitle?: string;
  @IsOptional() @IsString() consultationFee?: string;
  @IsOptional() @IsBoolean() hasOnlineBooking?: boolean;
  @IsOptional() @IsBoolean() acceptsClinicInsurance?: boolean;
  @IsOptional() @IsString() clinicInsuranceTypes?: string;
  @IsOptional() @IsString() attendanceDays?: string;
  @IsOptional() @IsBoolean() hasMultipleDoctors?: boolean;

  // Barbershop
  @IsOptional() @IsString() barbershopType?: string;
  @IsOptional() @IsString() chairCount?: string;
  @IsOptional() @IsString() services?: string;
  @IsOptional() @IsBoolean() hasBooking?: boolean;
  @IsOptional() @IsBoolean() acceptsWalkIn?: boolean;
  @IsOptional() @IsString() avgWaitTime?: string;
  @IsOptional() @IsString() priceRange?: string;

  // Gym
  @IsOptional() @IsString() gymType?: string;
  @IsOptional() @IsString() activities?: string;
  @IsOptional() @IsBoolean() hasPersonalTrainer?: boolean;
  @IsOptional() @IsBoolean() hasPool?: boolean;
  @IsOptional() @IsBoolean() hasSauna?: boolean;
  @IsOptional() @IsBoolean() hasLockers?: boolean;
  @IsOptional() @IsBoolean() hasCafeteria?: boolean;
  @IsOptional() @IsBoolean() hasParking?: boolean;
  @IsOptional() @IsString() subscriptionSystems?: string;
  @IsOptional() @IsString() monthlyPriceRange?: string;
}
