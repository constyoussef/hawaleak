import { IsOptional, IsString, MaxLength } from 'class-validator'

export class TargetsQueryDto {
  /** An area id (not the slug); the pilot area when absent. */
  @IsOptional() @IsString() @MaxLength(40) areaId?: string
}
