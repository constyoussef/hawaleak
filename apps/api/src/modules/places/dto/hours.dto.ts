import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** One weekly opening interval, minutes from local (Cairo) midnight. */
export class HoursRowDto {
  @IsInt() @Min(0) @Max(6) weekday!: number; // 0 = Sunday … 6 = Saturday
  @IsInt() @Min(0) @Max(1440) opensMin!: number;
  /** <= opensMin means it closes after midnight. */
  @IsInt() @Min(0) @Max(1440) closesMin!: number;
}

/** Date-range override: closed, or one special interval (e.g. Ramadan). */
export class HoursExceptionDto {
  @IsDateString() startsOn!: string;
  @IsDateString() endsOn!: string;
  @IsBoolean() closed!: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(1440) opensMin?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1440) closesMin?: number;
  @IsOptional() @IsString() @MaxLength(60) label?: string;
}

/** Replaces a place's whole schedule. */
export class SetHoursDto {
  @IsArray()
  @ArrayMaxSize(42) // up to 6 intervals a day
  @ValidateNested({ each: true })
  @Type(() => HoursRowDto)
  weekly!: HoursRowDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => HoursExceptionDto)
  exceptions?: HoursExceptionDto[];
}
