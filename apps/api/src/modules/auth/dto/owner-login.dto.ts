import { IsString, MaxLength, MinLength } from 'class-validator';

export class OwnerLoginDto {
  @IsString()
  @MaxLength(40)
  phone!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}
