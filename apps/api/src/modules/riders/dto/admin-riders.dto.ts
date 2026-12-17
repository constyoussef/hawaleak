import { Transform, Type } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator'

const toBool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value)

/** POST /platform/riders: phone and name only; the password is generated. */
export class AdminRiderCreateDto {
  @IsString()
  @MinLength(8)
  @MaxLength(40)
  phone!: string

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName!: string
}

/** POST /platform/riders/:id/suspend */
export class AdminRiderSuspendDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string
}

/** GET /platform/riders */
export class AdminRiderListQueryDto {
  @IsOptional()
  @IsIn(['PENDING', 'ACTIVE', 'SUSPENDED', 'DELETED'])
  status?: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'DELETED'

  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  available?: boolean

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20
}
