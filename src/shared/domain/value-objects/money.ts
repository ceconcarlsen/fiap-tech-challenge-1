import { ValidationError } from '../errors';

/**
 * Monetary value object (BRL). Uses integer cents internally to avoid
 * floating point rounding errors.
 */
export class Money {
  private constructor(public readonly cents: number) {}

  static fromCents(cents: number): Money {
    if (!Number.isInteger(cents) || cents < 0) {
      throw new ValidationError(`Invalid monetary amount: ${cents}`);
    }
    return new Money(cents);
  }

  static fromReais(reais: number): Money {
    if (!Number.isFinite(reais)) {
      throw new ValidationError(`Invalid monetary amount: ${reais}`);
    }
    return Money.fromCents(Math.round(reais * 100));
  }

  static zero(): Money {
    return new Money(0);
  }

  add(other: Money): Money {
    return new Money(this.cents + other.cents);
  }

  multiply(quantity: number): Money {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new ValidationError(`Invalid quantity: ${quantity}`);
    }
    return new Money(this.cents * quantity);
  }

  get reais(): number {
    return this.cents / 100;
  }

  equals(other: Money): boolean {
    return this.cents === other.cents;
  }
}
