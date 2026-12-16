import { IsBoolean, Equals, IsString, MaxLength, MinLength } from 'class-validator';

/** POST /account/password (ADR-062). The new password follows the sign-up policy. */
export class ChangePasswordDto {
  @IsString()
  @MaxLength(72)
  currentPassword!: string;

  /** Same rule as ClaimDto / sign-up: 8 to 72 characters (bcrypt reads 72 bytes). */
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword!: string;
}

/** POST /account/delete (ADR-062): the password again, and an explicit `confirm: true`. */
export class DeleteAccountDto {
  @IsString()
  @MaxLength(72)
  password!: string;

  @IsBoolean()
  @Equals(true, { message: 'confirm must be true' })
  confirm!: true;
}
