import { IsIn } from 'class-validator';

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export class PresignDto {
  @IsIn(IMAGE_TYPES)
  contentType!: ImageType;
}
