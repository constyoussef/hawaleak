import { BadRequestException } from '@nestjs/common';
import { normalizePhone } from './phone';

describe('normalizePhone', () => {
  it.each([
    '01012345678',
    '+201012345678',
    '00201012345678',
    '201012345678',
    '010 1234 5678',
    '+20 10-1234-5678',
    '٠١٠١٢٣٤٥٦٧٨',
    '+٢٠١٠١٢٣٤٥٦٧٨',
    ' (010) 1234.5678 ',
  ])('accepts %s', (input) => {
    expect(normalizePhone(input)).toBe('+201012345678');
  });

  it.each([['01112345678'], ['01212345678'], ['01512345678']])('accepts operator prefix %s', (input) => {
    expect(normalizePhone(input)).toBe(`+20${input.slice(1)}`);
  });

  it.each([
    '',
    'abc',
    '0101234567', // too short
    '010123456789', // too long
    '01312345678', // second digit 3
    '02012345678', // landline-ish
    '+441012345678',
    '+01012345678',
    '2001012345678',
    '+20 1012345678 x',
    '1012345678',
  ])('rejects %p', (input) => {
    expect(() => normalizePhone(input)).toThrow(BadRequestException);
    expect(() => normalizePhone(input)).toThrow('Invalid phone number');
  });
});
