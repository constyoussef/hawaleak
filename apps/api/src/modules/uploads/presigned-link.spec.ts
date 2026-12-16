import type { ConfigService } from '@nestjs/config';
import { EvidenceService } from '../claims/evidence.service';
import { UploadsService } from './uploads.service';

const ENV: Record<string, string> = {
  R2_ACCOUNT_ID: 'acc',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'photos',
  R2_PUBLIC_BASE_URL: 'https://pub-123.r2.dev',
  R2_EVIDENCE_BUCKET: 'evidence',
};
const config = { get: (key: string) => ENV[key] } as unknown as ConfigService;

/**
 * Real signing, no mock. The SDK's default puts the checksum of an empty
 * body in a presigned PUT, so storage can refuse the actual file.
 */
describe('presigned upload links carry no body checksum', () => {
  const params = (url: string) => [...new URL(url).searchParams.keys()].map((k) => k.toLowerCase());

  it('place photos', async () => {
    const { data } = await new UploadsService(config).presignPlacePhoto('image/jpeg');
    expect(params(data.uploadUrl)).toContain('x-amz-signature');
    expect(params(data.uploadUrl).filter((k) => k.includes('checksum'))).toEqual([]);
  });

  it('claim evidence', async () => {
    const res = await new EvidenceService(config).presignUpload('user-1', 1000);
    expect(params(res.uploadUrl)).toContain('x-amz-signature');
    expect(params(res.uploadUrl).filter((k) => k.includes('checksum'))).toEqual([]);
  });
});
