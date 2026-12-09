import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { PlaceType } from '@prisma/client';

/** Shared filters for the public discovery endpoints. */
class PlaceTypeFilter {
  /** Legacy (compat): maps to the built-in category with this type. */
  @IsOptional()
  @IsEnum(PlaceType)
  type?: PlaceType;

  /** Category slug (M1.2); wins over `type`. */
  @IsOptional()
  @Matches(/^[a-z][a-z0-9-]{1,39}$/)
  category?: string;
}

export class NearbyQueryDto extends PlaceTypeFilter {
  @Type(() => Number)
  @IsLatitude()
  lat!: number;

  @Type(() => Number)
  @IsLongitude()
  lng!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.1)
  @Max(50)
  radiusKm: number = 10;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}

export class TrendingQueryDto extends PlaceTypeFilter {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;
}

export class ReelsQueryDto extends PlaceTypeFilter {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  pageSize: number = 10;

  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;
}

export class ToggleDto {
  /** true = like/save, false = undo. */
  @IsBoolean()
  on!: boolean;
}

/** Query strings arrive as text: "true"/"false" must become real booleans. */
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class BrowseQueryDto extends PlaceTypeFilter {
  /** Area slug (M1.3); defaults to the legacy pilot area. Non-LIVE areas: staff only. */
  @IsOptional()
  @Matches(/^[a-z][a-z0-9-]{1,39}$/)
  area?: string;

  // lat and lng come together: if either is sent, both are validated (and required).
  @ValidateIf((o: BrowseQueryDto) => o.lat !== undefined || o.lng !== undefined)
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @ValidateIf((o: BrowseQueryDto) => o.lat !== undefined || o.lng !== undefined)
  @Type(() => Number)
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  openNow?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  delivery?: boolean;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  open24h?: boolean;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(60)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize: number = 20;
}

export const QA_ISSUES = ['missingHours', 'missingPhone', 'unverified', 'stale'] as const;
export type QaIssue = (typeof QA_ISSUES)[number];

export class QaQueryDto {
  @IsIn(QA_ISSUES)
  issue!: QaIssue;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;
}
