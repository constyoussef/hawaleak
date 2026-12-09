import { clientSupports } from './client-supports';

describe('clientSupports', () => {
  it.each([
    ['categories', true],
    [' Categories , other', true],
    ['other,categories', true],
    ['category', false],
    ['', false],
    [undefined, false],
  ])('%p -> %s', (header, expected) => {
    expect(clientSupports(header, 'categories')).toBe(expected);
  });

  it('accepts a repeated header', () => {
    expect(clientSupports(['x', 'categories'], 'categories')).toBe(true);
  });
});
