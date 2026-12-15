import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { StatusOverride } from '@prisma/client';
import { Transform } from 'class-transformer';
import { blankToNull } from '../../places/dto/location-fields.dto';

const URL_OPTS = {
  protocols: ['http', 'https'],
  require_protocol: true,
  require_tld: false,
};

/** The only fields a place owner may change (OwnerPlaceUpdate). */
export class OwnerUpdatePlaceDto {
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(30)
  phone?: string | null;
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(30)
  whatsapp?: string | null;
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUrl(URL_OPTS)
  @MaxLength(2048)
  coverImage?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl(URL_OPTS, { each: true })
  @MaxLength(2048, { each: true })
  images?: string[];

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUrl(URL_OPTS)
  @MaxLength(2048)
  menuUrl?: string | null;
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(300)
  offerings?: string | null;
  @IsOptional() @IsBoolean() hasDelivery?: boolean;

  // How to find the door (BL1.4, founder decision 2026-12-15): owners edit
  // these directly. Street, building number and the pin stay staff-only, so
  // the whitelist strips them. Blank clears (null).
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(120)
  landmark?: string | null;
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(120)
  landmarkAr?: string | null;
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(300)
  accessNotes?: string | null;
  @IsOptional()
  @Transform(blankToNull)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(300)
  accessNotesAr?: string | null;
}

/** `status: null` clears the override; otherwise `until` is required. */
export class StatusOverrideDto {
  @ValidateIf((_o, v) => v !== null)
  @IsIn(Object.values(StatusOverride))
  status!: StatusOverride | null;

  @IsOptional()
  @IsDateString()
  until?: string;
}
