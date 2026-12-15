import { ValidationError } from '../errors';
import { LicensePlate } from './license-plate';

describe('LicensePlate', () => {
  it.each([
    ['ABC1234', 'ABC1234', false],
    ['abc-1234', 'ABC1234', false],
    ['BRA2E19', 'BRA2E19', true],
    ['bra2e19', 'BRA2E19', true],
  ])('accepts %s', (input, expected, mercosul) => {
    const plate = LicensePlate.create(input);
    expect(plate.value).toBe(expected);
    expect(plate.isMercosul).toBe(mercosul);
  });

  it.each(['', 'AB1234', 'ABCD123', '1234ABC', 'ABC12345', 'ABC1DE2'])('rejects %s', (input) => {
    expect(() => LicensePlate.create(input)).toThrow(ValidationError);
  });

  it('compares by value', () => {
    expect(LicensePlate.create('abc-1234').equals(LicensePlate.create('ABC1234'))).toBe(true);
  });
});
