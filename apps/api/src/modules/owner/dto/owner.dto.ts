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
