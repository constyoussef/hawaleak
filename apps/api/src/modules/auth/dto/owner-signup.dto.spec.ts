import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'
import { OwnerSignupDto } from './owner-signup.dto'

const errors = (o: object) =>
  validateSync(plainToInstance(OwnerSignupDto, o), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property)

describe('OwnerSignupDto', () => {
  it('takes a phone and a password of 8 to 72 characters', () => {
    expect(errors({ phone: '01012345678', password: 'long-enough' })).toEqual([])
    expect(errors({ phone: '01012345678', password: 'short' })).toEqual(['password'])
    expect(errors({ phone: '01012345678', password: 'x'.repeat(73) })).toEqual(['password'])
    expect(errors({ password: 'long-enough' })).toEqual(['phone'])
  })

  it('refuses extra fields such as a role', () => {
    expect(errors({ phone: '01012345678', password: 'long-enough', role: 'ADMIN' })).toEqual(['role'])
  })
})
