import { Transform, Type } from 'class-transformer'
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator'

/** Query strings arrive as text: "true"/"false" must become real booleans. */
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value

/** GET /changes */
export class ChangeListQueryDto {
  /** true: the owner phone/WhatsApp changes waiting for an admin. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  needsReview?: boolean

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
  pageSize: number = 50
}
