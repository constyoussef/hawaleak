import 'reflect-metadata'
import { NotFoundException } from '@nestjs/common'
import { GUARDS_METADATA } from '@nestjs/common/constants'
import { AuthEmailEnabledGuard, authEmailEnabled } from './auth-email-enabled.guard'
import { cleanDeviceId, EmailAuthController } from './email-auth.controller'
import { EmailStartDto, EmailVerifyDto } from './email-auth.dto'
import { FakeEmailSender } from './email-sender'
import { loginCodeEmail } from './email-templates'
import { ResendEmailSender } from './resend-email-sender'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'

describe('AUTH_EMAIL flag', () => {
  const saved = process.env.AUTH_EMAIL
  afterEach(() => (saved === undefined ? delete process.env.AUTH_EMAIL : (process.env.AUTH_EMAIL = saved)))

  it('is off by default and for anything but "on"', () => {
    expect(authEmailEnabled({})).toBe(false)
    for (const v of ['off', '', 'true', '1', 'onn']) expect(authEmailEnabled({ AUTH_EMAIL: v })).toBe(false)
    for (const v of ['on', ' ON ']) expect(authEmailEnabled({ AUTH_EMAIL: v })).toBe(true)
  })

  it('the guard answers 404 while off', () => {
    const guard = new AuthEmailEnabledGuard()
    delete process.env.AUTH_EMAIL
    expect(() => guard.canActivate()).toThrow(NotFoundException)
    process.env.AUTH_EMAIL = 'on'
    expect(guard.canActivate()).toBe(true)
  })

  it('is the first guard on the controller, before the throttler', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, EmailAuthController) as { name: string }[]
    expect(guards[0]).toBe(AuthEmailEnabledGuard)
    expect(guards[1].name).toBe('ThrottlerGuard')
  })
})

describe('DTOs', () => {
  const errs = (cls: any, body: object) => validateSync(plainToInstance(cls, body))
  it('trim and lower-case the email, and need a 6-digit code', () => {
    const dto = plainToInstance(EmailVerifyDto, { email: '  A@B.com ', code: '123456' })
    expect(dto.email).toBe('a@b.com')
    expect(validateSync(dto)).toHaveLength(0)
    expect(errs(EmailVerifyDto, { email: 'a@b.com', code: '12345' })).not.toHaveLength(0)
    expect(errs(EmailVerifyDto, { email: 'a@b.com', code: '12345a' })).not.toHaveLength(0)
    expect(errs(EmailStartDto, { email: 'not-an-email' })).not.toHaveLength(0)
    expect(errs(EmailStartDto, { email: 'a@b.com', locale: 'fr' })).not.toHaveLength(0)
    expect(errs(EmailStartDto, { email: 'a@b.com', locale: 'ar' })).toHaveLength(0)
  })
})

describe('device id header', () => {
  it('keeps sane values and drops the rest', () => {
    expect(cleanDeviceId('abcd-1234-efgh')).toBe('abcd-1234-efgh')
    expect(cleanDeviceId('short')).toBeNull()
    expect(cleanDeviceId('has spaces in it!')).toBeNull()
    expect(cleanDeviceId(undefined)).toBeNull()
  })
})

describe('FakeEmailSender', () => {
  it('logs the code only when NODE_ENV is development', async () => {
    for (const [env, logs] of [['development', true], ['test', false], ['production', false]] as const) {
      const s = new FakeEmailSender({ NODE_ENV: env })
      const spy = jest.spyOn((s as any).log, 'log').mockImplementation(() => undefined)
      await s.sendLoginCode('a@b.com', '123456', 'en')
      expect(spy).toHaveBeenCalledTimes(logs ? 1 : 0)
      expect(s.sent[0]).toMatchObject({ to: 'a@b.com', code: '123456' })
    }
  })
})

describe('login code email', () => {
  it('is short, has the code, and no links', () => {
    for (const locale of ['ar', 'en'] as const) {
      const m = loginCodeEmail('042917', locale)
      expect(m.subject).toContain('042917')
      expect(m.text).toContain('042917')
      expect(m.html).toContain('042917')
      expect(m.html + m.text).not.toMatch(/https?:|href/i)
    }
    expect(loginCodeEmail('111111', 'ar').html).toContain('dir="rtl"')
    expect(loginCodeEmail('111111', 'ar').text).toMatch(/[\u0600-\u06FF]/)
    expect(loginCodeEmail('111111', 'en').html).toContain('dir="ltr"')
  })
})

describe('ResendEmailSender', () => {
  it('posts to Resend with the key and the message', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: true })
    await new ResendEmailSender('re_key', 'Hawaleak <login@mail.example.com>', fetchFn as never).sendLoginCode('a@b.com', '123456', 'en')
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers.Authorization).toBe('Bearer re_key')
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ from: 'Hawaleak <login@mail.example.com>', to: ['a@b.com'] })
    expect(body.text).toContain('123456')
  })

  it('throws when Resend refuses', async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: false, status: 422, text: async () => 'bad' })
    const s = new ResendEmailSender('k', 'f', fetchFn as never)
    jest.spyOn((s as any).log, 'error').mockImplementation(() => undefined)
    await expect(s.sendLoginCode('a@b.com', '123456', 'en')).rejects.toThrow('422')
  })
})
