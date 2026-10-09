import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PresignDto } from './dto/presign.dto';
import { UploadsService } from './uploads.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: jest.fn() }));

const CONFIG = {
  R2_ACCOUNT_ID: 'acc',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'hawaleak-staging',
  R2_PUBLIC_BASE_URL: 'https://pub-123.r2.dev/',
};

async function serviceWith(env: Record<string, string | undefined>) {
  const moduleRef = await Test.createTestingModule({
    providers: [UploadsService, { provide: ConfigService, useValue: { get: (k: string) => env[k] } }],
  }).compile();
  return moduleRef.get(UploadsService);
}

describe('UploadsService.presignPlacePhoto', () => {
  beforeEach(() => (getSignedUrl as jest.Mock).mockResolvedValue('https://signed.example/put'));

  it('returns a signed PUT URL and the public URL under places/', async () => {
    const res = await (await serviceWith(CONFIG)).presignPlacePhoto('image/jpeg');
    expect(res.data.uploadUrl).toBe('https://signed.example/put');
    expect(res.data.key).toMatch(/^places\/[0-9a-f-]{36}\.jpg$/);
    expect(res.data.publicUrl).toBe(`https://pub-123.r2.dev/${res.data.key}`);
    const [, command, opts] = (getSignedUrl as jest.Mock).mock.calls[0];
    expect(command.input).toMatchObject({ Bucket: 'hawaleak-staging', ContentType: 'image/jpeg' });
    expect(opts).toEqual({ expiresIn: 300 });
  });

  it('fails clearly when R2 is not configured', async () => {
    const svc = await serviceWith({ ...CONFIG, R2_SECRET_ACCESS_KEY: undefined });
    await expect(svc.presignPlacePhoto('image/png')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('PresignDto', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', async (contentType) => {
    expect(await validate(plainToInstance(PresignDto, { contentType }))).toHaveLength(0);
  });

  it.each(['application/pdf', 'image/svg+xml', 'text/html', ''])('rejects %s', async (contentType) => {
    expect((await validate(plainToInstance(PresignDto, { contentType }))).length).toBeGreaterThan(0);
  });
});
