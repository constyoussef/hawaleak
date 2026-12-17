import { JwtService } from '@nestjs/jwt'
import { AiAssertionService, type AiAssertionClaims } from './ai-assertion.service'

const SECRET = 'a'.repeat(32)

describe('AiAssertionService', () => {
  const saved = { ...process.env }
  beforeEach(() => {
    process.env.AI_SERVICE_SECRET = SECRET
    process.env.JWT_SECRET = 'j'.repeat(40)
  })
  afterEach(() => {
    process.env = { ...saved }
  })
  const svc = new AiAssertionService()
  const jwt = new JwtService()

  it('signs the claims the spec lists, HS256, aud hawaleak-ai, 60 s', () => {
    const token = svc.sign({ sub: 'user1', sid: 'sess1' }, 'ar', 'req-1')
    const c = jwt.verify<AiAssertionClaims>(token, { secret: SECRET, algorithms: ['HS256'], audience: 'hawaleak-ai', issuer: 'hawaleak-api' })
    expect(c).toMatchObject({ iss: 'hawaleak-api', aud: 'hawaleak-ai', sub: 'user1', sid: 'sess1', locale: 'ar', rid: 'req-1' })
    expect(c.exp - c.iat).toBe(60)
    expect(c.jti).toEqual(expect.any(String))
    expect(JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString()).alg).toBe('HS256')
  })

  it('uses a fresh jti each time and "none" when the token has no session', () => {
    const a = jwt.decode(svc.sign({ sub: 'u' }, 'en', 'r')) as AiAssertionClaims
    const b = jwt.decode(svc.sign({ sub: 'u' }, 'en', 'r')) as AiAssertionClaims
    expect(a.jti).not.toBe(b.jti)
    expect(a.sid).toBe('none')
  })

  it('is rejected with another key, another audience, or after expiry', () => {
    const token = svc.sign({ sub: 'u' }, 'en', 'r')
    expect(() => jwt.verify(token, { secret: 'b'.repeat(32) })).toThrow()
    expect(() => jwt.verify(token, { secret: SECRET, audience: 'hawaleak-api-internal' })).toThrow()
    expect(() => jwt.verify(token, { secret: SECRET, clockTimestamp: Math.floor(Date.now() / 1000) + 61 })).toThrow(/expired/)
  })

  it('cannot be verified with JWT_SECRET', () => {
    const token = svc.sign({ sub: 'u' }, 'en', 'r')
    expect(() => jwt.verify(token, { secret: process.env.JWT_SECRET })).toThrow()
  })

  it('refuses to sign without a long enough secret, or with JWT_SECRET as the secret', () => {
    process.env.AI_SERVICE_SECRET = 'short'
    expect(() => svc.sign({ sub: 'u' }, 'en', 'r')).toThrow(/AI_SERVICE_SECRET/)
    process.env.AI_SERVICE_SECRET = process.env.JWT_SECRET
    expect(() => svc.sign({ sub: 'u' }, 'en', 'r')).toThrow(/JWT_SECRET/)
  })
})
