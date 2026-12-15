import { ValidationError } from '../errors';
import { Money } from './money';

describe('Money', () => {
  it('converts reais to cents without floating point errors', () => {
    expect(Money.fromReais(0.1).add(Money.fromReais(0.2)).cents).toBe(30);
    expect(Money.fromReais(149.9).cents).toBe(14990);
  });

  it('adds and multiplies', () => {
    const total = Money.fromCents(1000).multiply(3).add(Money.fromCents(50));
    expect(total.cents).toBe(3050);
    expect(total.reais).toBe(30.5);
  });

  it('zero is the neutral element of addition', () => {
    expect(Money.zero().add(Money.fromCents(10)).equals(Money.fromCents(10))).toBe(true);
  });

  it.each([-1, 1.5, Number.NaN])('rejects invalid cents %p', (value) => {
    expect(() => Money.fromCents(value)).toThrow(ValidationError);
  });

  it('rejects non-finite reais', () => {
    expect(() => Money.fromReais(Number.POSITIVE_INFINITY)).toThrow(ValidationError);
  });

  it.each([-1, 0.5])('rejects invalid quantity %p', (quantity) => {
    expect(() => Money.fromCents(100).multiply(quantity)).toThrow(ValidationError);
  });
});
