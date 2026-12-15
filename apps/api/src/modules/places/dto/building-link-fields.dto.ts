import { IsBoolean, IsOptional, IsString } from 'class-validator'
import { LocationFieldsDto } from './location-fields.dto'

/**
 * Staff-only building links on a place (ADR-052, BL1.5). `null` clears a
 * link (`buildingId: null` clears floor, unit and entrance too). The owner
 * DTOs do not extend this, so owners cannot send them (proposals: BL2).
 */
export class BuildingLinkFieldsDto extends LocationFieldsDto {
  @IsOptional() @IsString() buildingId?: string | null
  @IsOptional() @IsString() floorId?: string | null
  @IsOptional() @IsString() unitId?: string | null
  @IsOptional() @IsString() entranceId?: string | null
  /** Take the building's point as the place's point (a normal pin move). */
  @IsOptional() @IsBoolean() useBuildingPoint?: boolean
}
