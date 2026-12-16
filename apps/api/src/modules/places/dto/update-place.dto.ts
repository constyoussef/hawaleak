import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreatePlaceDto } from './create-place.dto';

/** The create-only inputs (collector evidence, duplicate override) are not part of an edit. */
export class UpdatePlaceDto extends PartialType(
  OmitType(CreatePlaceDto, ['gpsFix', 'confirmNotDuplicate'] as const),
) {}
