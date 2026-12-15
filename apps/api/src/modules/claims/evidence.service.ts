import { randomUUID } from 'node:crypto'
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

/** Signed URLs (upload and view) are only valid for 5 minutes. */
export const EVIDENCE_URL_TTL_SECONDS = 300
/** The largest evidence photo, in bytes (signed into the upload URL). */
export const EVIDENCE_MAX_BYTES = 8 * 1024 * 1024
/** EXIF lives in the first segments of a JPEG: 128 KiB is plenty. */
export const EVIDENCE_HEAD_BYTES = 128 * 1024
const CONTENT_TYPE = 'image/jpeg'
const PREFIX = 'evidence'

/** The key prefix every object of this claimant lives under. */
export const evidencePrefix = (claimantId: string) => `${PREFIX}/${claimantId}/`

/**
 * Whether `key` is an evidence key of this claimant: `evidence/<id>/<name>.jpg`
 * with no path tricks. A claim may only point at its own claimant's uploads.
 */
export function isEvidenceKeyOf(claimantId: string, key: string): boolean {
  if (!claimantId || claimantId.includes('/')) return false
  const prefix = evidencePrefix(claimantId)
  if (!key.startsWith(prefix)) return false
  return /^[A-Za-z0-9-]+\.jpg$/.test(key.slice(prefix.length))
}

/**
 * Claim evidence in a second, private R2 bucket (P2.4, ADR-043): no public
 * domain, so a photo is only ever readable through a short signed GET that
 * the platform route hands to a `claims.review` holder.
 */
@Injectable()
export class EvidenceService {
  private client?: S3Client

  constructor(private readonly config: ConfigService) {}

  private bucket(): string {
    const bucket = this.config.get<string>('R2_EVIDENCE_BUCKET')
    if (!bucket) throw new ServiceUnavailableException('Evidence storage is not configured')
    return bucket
  }

  private s3(): S3Client {
    if (this.client) return this.client
    const accountId = this.config.get<string>('R2_ACCOUNT_ID')
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID')
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY')
    if (!accountId || !accessKeyId || !secretAccessKey)
      throw new ServiceUnavailableException('Evidence storage is not configured')
    this.client = new S3Client({
      region: 'auto',
      // Presigned PUTs: the default adds the checksum of an empty body to the
      // link, so storage can refuse the real file.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    })
    return this.client
  }

  /**
   * A presigned PUT for one JPEG under `evidence/<claimantId>/`. The key is
   * the server's choice; the client declares the size, which is signed, so
   * R2 refuses a body of any other length.
   */
  async presignUpload(claimantId: string, sizeBytes: number) {
    if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > EVIDENCE_MAX_BYTES)
      throw new BadRequestException(
        `The photo must be between 1 byte and ${EVIDENCE_MAX_BYTES / (1024 * 1024)} MB`,
      )
    const bucket = this.bucket()
    const client = this.s3()
    const key = `${evidencePrefix(claimantId)}${randomUUID()}.jpg`
    const uploadUrl = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: CONTENT_TYPE,
        ContentLength: sizeBytes,
      }),
      {
        expiresIn: EVIDENCE_URL_TTL_SECONDS,
        signableHeaders: new Set(['content-type', 'content-length']),
      },
    )
    return { uploadUrl, key, expiresIn: EVIDENCE_URL_TTL_SECONDS }
  }

  /** A presigned GET for an evidence object, valid for 5 minutes. */
  async signedViewUrl(key: string): Promise<string> {
    const bucket = this.bucket()
    return getSignedUrl(
      this.s3(),
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: EVIDENCE_URL_TTL_SECONDS },
    )
  }

  /**
   * The first 128 KiB of an object (a ranged GET), enough to read EXIF, or
   * null when it was never uploaded.
   */
  async readHead(key: string): Promise<Buffer | null> {
    const bucket = this.bucket()
    try {
      const res = await this.s3().send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          Range: `bytes=0-${EVIDENCE_HEAD_BYTES - 1}`,
        }),
      )
      if (!res.Body) return Buffer.alloc(0)
      return Buffer.from(await res.Body.transformToByteArray())
    } catch (e) {
      const err = e as { name?: string; $metadata?: { httpStatusCode?: number } }
      if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) return null
      // A range on an empty object: it exists, it just has no bytes.
      if (err.$metadata?.httpStatusCode === 416) return Buffer.alloc(0)
      throw e
    }
  }

  /** Deletes an object. S3 answers 204 for a key that is already gone. */
  async delete(key: string): Promise<void> {
    const bucket = this.bucket()
    await this.s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
  }
}
