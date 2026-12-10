import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Test } from '@nestjs/testing'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { EVIDENCE_MAX_BYTES, EvidenceService, isEvidenceKeyOf } from './evidence.service'

jest.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: jest.fn() }))
const send = jest.fn()
jest.mock('@aws-sdk/client-s3', () => {
  const actual = jest.requireActual('@aws-sdk/client-s3')
  return { ...actual, S3Client: jest.fn().mockImplementation(() => ({ send })) }
})

const CONFIG = {
  R2_ACCOUNT_ID: 'acc',
  R2_ACCESS_KEY_ID: 'key',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_EVIDENCE_BUCKET: 'hawaleak-evidence',
}

async function serviceWith(env: Record<string, string | undefined>) {
  const moduleRef = await Test.createTestingModule({
    providers: [EvidenceService, { provide: ConfigService, useValue: { get: (k: string) => env[k] } }],
  }).compile()
  return moduleRef.get(EvidenceService)
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(getSignedUrl as jest.Mock).mockResolvedValue('https://signed.example/x')
})

describe('EvidenceService.presignUpload', () => {
  it('signs a 5-minute PUT for a server-chosen key under the claimant, jpeg only, with the length', async () => {
    const res = await (await serviceWith(CONFIG)).presignUpload('user-1', 1234)
    expect(res).toEqual({
      uploadUrl: 'https://signed.example/x',
      key: expect.stringMatching(/^evidence\/user-1\/[0-9a-f-]{36}\.jpg$/),
      expiresIn: 300,
    })
    const [, command, opts] = (getSignedUrl as jest.Mock).mock.calls[0]
    expect(command.input).toMatchObject({
      Bucket: 'hawaleak-evidence',
      Key: res.key,
      ContentType: 'image/jpeg',
      ContentLength: 1234,
    })
    expect(opts.expiresIn).toBe(300)
    expect([...opts.signableHeaders]).toEqual(expect.arrayContaining(['content-length', 'content-type']))
  })

  it('gives a different key each time', async () => {
    const svc = await serviceWith(CONFIG)
    expect((await svc.presignUpload('u', 1)).key).not.toBe((await svc.presignUpload('u', 1)).key)
  })

  it('accepts exactly the maximum size', async () => {
    await expect((await serviceWith(CONFIG)).presignUpload('u', EVIDENCE_MAX_BYTES)).resolves.toBeDefined()
  })

  it.each([0, -5, EVIDENCE_MAX_BYTES + 1, 1.5, NaN])('refuses a size of %p', async (size) => {
    await expect((await serviceWith(CONFIG)).presignUpload('u', size)).rejects.toBeInstanceOf(BadRequestException)
    expect(getSignedUrl).not.toHaveBeenCalled()
  })

  it.each(['R2_EVIDENCE_BUCKET', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'])(
    'answers 503 when %s is missing',
    async (missing) => {
      const svc = await serviceWith({ ...CONFIG, [missing]: undefined })
      await expect(svc.presignUpload('u', 10)).rejects.toBeInstanceOf(ServiceUnavailableException)
    },
  )
})

describe('EvidenceService.signedViewUrl', () => {
  it('signs a 5-minute GET of the key in the evidence bucket', async () => {
    const url = await (await serviceWith(CONFIG)).signedViewUrl('evidence/u/a.jpg')
    expect(url).toBe('https://signed.example/x')
    const [, command, opts] = (getSignedUrl as jest.Mock).mock.calls[0]
    expect(command.input).toEqual({ Bucket: 'hawaleak-evidence', Key: 'evidence/u/a.jpg' })
    expect(opts).toEqual({ expiresIn: 300 })
  })

  it('answers 503 without config', async () => {
    await expect((await serviceWith({})).signedViewUrl('k')).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})

describe('EvidenceService.delete', () => {
  it('deletes the object from the evidence bucket', async () => {
    send.mockResolvedValue({})
    await (await serviceWith(CONFIG)).delete('evidence/u/a.jpg')
    expect(send.mock.calls[0][0].input).toEqual({ Bucket: 'hawaleak-evidence', Key: 'evidence/u/a.jpg' })
  })

  it('answers 503 without config', async () => {
    await expect((await serviceWith({})).delete('k')).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})

describe('EvidenceService.readHead', () => {
  const body = (bytes: number[]) => ({ transformToByteArray: async () => Uint8Array.from(bytes) })

  it('reads the first 128 KiB with a ranged GET and returns a Buffer', async () => {
    send.mockResolvedValue({ Body: body([1, 2, 3]) })
    const got = await (await serviceWith(CONFIG)).readHead('evidence/u/a.jpg')
    expect(got).toEqual(Buffer.from([1, 2, 3]))
    expect(send.mock.calls[0][0].input).toEqual({
      Bucket: 'hawaleak-evidence',
      Key: 'evidence/u/a.jpg',
      Range: 'bytes=0-131071',
    })
  })

  it('returns null when the object is missing (NoSuchKey or 404)', async () => {
    const svc = await serviceWith(CONFIG)
    send.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoSuchKey' }))
    await expect(svc.readHead('k')).resolves.toBeNull()
    send.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotFound', $metadata: { httpStatusCode: 404 } }))
    await expect(svc.readHead('k')).resolves.toBeNull()
  })

  it('returns an empty buffer for an empty object (416)', async () => {
    send.mockRejectedValue(Object.assign(new Error('x'), { $metadata: { httpStatusCode: 416 } }))
    await expect((await serviceWith(CONFIG)).readHead('k')).resolves.toEqual(Buffer.alloc(0))
  })

  it('rethrows any other failure', async () => {
    send.mockRejectedValue(Object.assign(new Error('boom'), { $metadata: { httpStatusCode: 500 } }))
    await expect((await serviceWith(CONFIG)).readHead('k')).rejects.toThrow('boom')
  })

  it('answers 503 without config', async () => {
    await expect((await serviceWith({})).readHead('k')).rejects.toBeInstanceOf(ServiceUnavailableException)
  })
})

describe('isEvidenceKeyOf', () => {
  it('accepts a key under the claimant', () => {
    expect(isEvidenceKeyOf('u1', 'evidence/u1/3f2c-ab.jpg')).toBe(true)
  })
  it.each([
    'evidence/u2/a.jpg',
    'evidence/u1/../u2/a.jpg',
    'evidence/u1/sub/a.jpg',
    'evidence/u1/a.png',
    'evidence/u1/',
    'places/a.jpg',
    'evidence/u10/a.jpg',
  ])('refuses %s', (key) => {
    expect(isEvidenceKeyOf('u1', key)).toBe(false)
  })
  it('refuses a claimant id that could escape the prefix', () => {
    expect(isEvidenceKeyOf('u1/x', 'evidence/u1/x/a.jpg')).toBe(false)
    expect(isEvidenceKeyOf('', 'evidence//a.jpg')).toBe(false)
  })
})
