import { ValidationError } from '../errors';

const LEGACY_PATTERN = /^[A-Z]{3}\d{4}$/; // ABC1234
const MERCOSUL_PATTERN = /^[A-Z]{3}\d[A-Z]\d{2}$/; // ABC1D23

/**
 * Vehicle license plate value object. Accepts the legacy Brazilian format and the Mercosul
 * format, with or without hyphen and in any case. Stored normalized (uppercase, no hyphen).
 */
export class LicensePlate {
  private constructor(public readonly value: string) {}

  static create(input: string): LicensePlate {
    const normalized = (input ?? '').toUpperCase().replace(/[-\s]/g, '');
    if (!LEGACY_PATTERN.test(normalized) && !MERCOSUL_PATTERN.test(normalized)) {
      throw new ValidationError(
        `Invalid license plate: ${input}. Use the ABC1234 or Mercosul ABC1D23 format`,
      );
    }
    return new LicensePlate(normalized);
  }

  get isMercosul(): boolean {
    return MERCOSUL_PATTERN.test(this.value);
  }

  equals(other: LicensePlate): boolean {
    return this.value === other.value;
  }
}
