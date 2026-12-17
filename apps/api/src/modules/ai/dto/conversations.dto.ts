import { Transform, Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

export class UpdateConversationDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title?: string

  @IsOptional()
  @IsIn(['active', 'archived'])
  status?: 'active' | 'archived'
  // A body with neither field is 400: checked in the controller.
}

export class ListConversationsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^[A-Za-z0-9_-]+$/)
  cursor?: string // opaque base64url; NestJS never decodes it

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20

  @IsOptional()
  @IsIn(['active', 'archived'])
  status: 'active' | 'archived' = 'active'
}

export class ConversationHistoryQueryDto {
  @IsOptional()
  @IsUUID()
  beforeMessageId?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 30
}

export class ResumeQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  after?: number
}
