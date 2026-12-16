import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional } from 'class-validator'
import { BUSINESS_INSIGHT_DAYS } from '@hawaleak/types'

/** GET /businesses/:businessId/insights?days=1|7|30 (default 7). */
export class InsightsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([...BUSINESS_INSIGHT_DAYS])
  days?: number
}
