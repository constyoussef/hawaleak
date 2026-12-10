import { IsString, Length, MaxLength } from 'class-validator';

/** A 6-digit authenticator code or a backup code (`xxxxx-xxxxx`). */
export class MfaCodeDto {
  @IsString()
  @Length(6, 20)
  code!: string;
}

/** The password step's challenge token (POST /auth/login answered `mfa`). */
export class MfaChallengeDto {
  @IsString()
  @MaxLength(2000)
  mfaToken!: string;
}

export class MfaLoginDto extends MfaChallengeDto {
  @IsString()
  @Length(6, 20)
  code!: string;
}
