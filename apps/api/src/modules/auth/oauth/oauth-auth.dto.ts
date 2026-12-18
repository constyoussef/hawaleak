import { Type } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class GoogleSignInDto {
  @IsString()
  @MinLength(20)
  @MaxLength(8192)
  idToken!: string;
}

/** What Apple's sheet returns, first sign-in only. */
export class AppleFullNameDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  givenName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  familyName?: string;
}

export class AppleSignInDto {
  @IsString()
  @MinLength(20)
  @MaxLength(8192)
  identityToken!: string;

  /** The raw nonce; the app sent its SHA-256 hex to Apple. */
  @IsString()
  @MinLength(8)
  @MaxLength(256)
  nonce!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AppleFullNameDto)
  fullName?: AppleFullNameDto;

  /** Apple's one-time code, swapped for a refresh token we keep to revoke at deletion. */
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  authorizationCode?: string;
}
