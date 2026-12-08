import { IsString, MaxLength, MinLength } from 'class-validator';

export class ClaimDto {
  @IsString()
  @MaxLength(32)
  code!: string;

  @IsString()
  @MaxLength(40)
  phone!: string;

  /** bcrypt only reads the first 72 bytes. */
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}
