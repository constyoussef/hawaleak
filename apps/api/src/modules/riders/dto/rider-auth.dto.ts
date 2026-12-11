import { IsString, MaxLength, MinLength } from 'class-validator'

/** POST /rider/auth/login: phone + password, normalised like owner login. */
export class RiderLoginDto {
  @IsString()
  @MaxLength(40)
  phone!: string

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string
}

/** POST /rider/auth/password: same password rules as sign-up (8-72, bcrypt reads 72 bytes). */
export class RiderPasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  currentPassword!: string

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword!: string
}
