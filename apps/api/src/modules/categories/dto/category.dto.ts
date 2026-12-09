import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { AttributeType } from '@prisma/client';

/** The fixed category tint set (tokens: cat-teal … cat-cyan). */
export const COLOR_KEYS = ['teal', 'blue', 'orange', 'brown', 'violet', 'olive', 'indigo', 'cyan'] as const;

const SLUG = /^[a-z][a-z0-9-]{1,39}$/;
const ATTR_KEY = /^[a-z][a-zA-Z0-9]{0,39}$/;
const OPTION_VALUE = /^[a-zA-Z0-9_-]{1,40}$/;
const ICON = /^[a-z0-9-]{2,60}$/;

class CategoryFields {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) nameAr?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) nameEn?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) pluralAr?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) pluralEn?: string;
  /** Ionicons glyph name (the app falls back to a generic icon if unknown). */
  @IsOptional() @Matches(ICON) icon?: string;
  @IsOptional() @IsIn(COLOR_KEYS) colorKey?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sort?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() supportsDoctors?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  keywords?: string[];
}

export class CreateCategoryDto extends CategoryFields {
  /** Latin, unique; immutable (URLs and filters use it). */
  @Matches(SLUG, { message: 'slug must be lowercase latin letters, digits or dashes' })
  slug!: string;

  @IsString() @MinLength(1) @MaxLength(60) declare nameAr: string;
  @IsString() @MinLength(1) @MaxLength(60) declare nameEn: string;
  @IsString() @MinLength(1) @MaxLength(60) declare pluralAr: string;
  @IsString() @MinLength(1) @MaxLength(60) declare pluralEn: string;
  @Matches(ICON) declare icon: string;
  @IsIn(COLOR_KEYS) declare colorKey: string;
}

/** Slug and legacyType never change. */
export class UpdateCategoryDto extends CategoryFields {}

export class AttributeOptionDto {
  @Matches(OPTION_VALUE, { message: 'option value must be latin letters, digits, _ or -' })
  value!: string;
  @IsString() @MinLength(1) @MaxLength(80) labelAr!: string;
  @IsString() @MinLength(1) @MaxLength(80) labelEn!: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  keywords?: string[];
}

class AttributeFields {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) labelAr?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) labelEn?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => AttributeOptionDto)
  options?: AttributeOptionDto[];
  @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @IsOptional() @IsBoolean() filterable?: boolean;
  @IsOptional() @IsBoolean() showOnCard?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sort?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateAttributeDto extends AttributeFields {
  @Matches(ATTR_KEY, { message: 'key must be camelCase latin letters and digits' })
  key!: string;
  @IsEnum(AttributeType) type!: AttributeType;
  @IsString() @MinLength(1) @MaxLength(80) declare labelAr: string;
  @IsString() @MinLength(1) @MaxLength(80) declare labelEn: string;
}

/** `key` never changes; `type` only while no place has a value for it. */
export class UpdateAttributeDto extends AttributeFields {
  @IsOptional() @IsEnum(AttributeType) type?: AttributeType;
}
