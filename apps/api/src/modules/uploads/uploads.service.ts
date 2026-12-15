import { randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { ImageType } from './dto/presign.dto';

const EXTENSIONS: Record<ImageType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
/** A presigned upload URL is only valid briefly. */
const EXPIRES_IN_SECONDS = 300;

/**
 * Photo uploads to Cloudflare R2 (S3-compatible). The app asks for a
 * presigned PUT URL, uploads the file straight to R2, then saves the
 * returned public URL on the place. Files never pass through the API.
 */
@Injectable()
export class UploadsService {
  private client?: S3Client;

  constructor(private readonly config: ConfigService) {}

  private s3() {
    if (this.client) return this.client;
    const accountId = this.config.get<string>('R2_ACCOUNT_ID');
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY');
    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new ServiceUnavailableException('Photo uploads are not configured');
    }
    this.client = new S3Client({
      region: 'auto',
      // Presigned PUTs: the default adds the checksum of an empty body to the
      // link, so storage can refuse the real file.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });
    return this.client;
  }

  async presignPlacePhoto(contentType: ImageType) {
    const bucket = this.config.get<string>('R2_BUCKET');
    const publicBase = this.config.get<string>('R2_PUBLIC_BASE_URL');
    if (!bucket || !publicBase) throw new ServiceUnavailableException('Photo uploads are not configured');

    const key = `places/${randomUUID()}.${EXTENSIONS[contentType]}`;
    const uploadUrl = await getSignedUrl(
      this.s3(),
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: EXPIRES_IN_SECONDS },
    );
    return { data: { uploadUrl, publicUrl: `${publicBase.replace(/\/$/, '')}/${key}`, key } };
  }
}
