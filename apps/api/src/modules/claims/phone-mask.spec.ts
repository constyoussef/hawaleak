import { maskPhone } from './phone-mask';

describe('maskPhone', () => {
  it('keeps the country code, first 2 and last 3 national digits', () => {
    expect(maskPhone('+201012345678')).toBe('+20 10•••••678');
  });

  it('never leaks the full number, whatever the input', () => {
    expect(maskPhone('+201112345678')).toBe('+20 11•••••678');
    expect(maskPhone(null)).toBe('•••');
    expect(maskPhone('garbage')).toBe('•••');
    expect(maskPhone('+201012345678')).not.toContain('12345');
  });
});
