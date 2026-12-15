import { ValidationError } from '../errors';

export enum DocumentType {
  CPF = 'CPF',
  CNPJ = 'CNPJ',
}

/**
 * Value object that identifies a customer: CPF (individual) or CNPJ (company).
 *
 * - Accepts masked or unmasked input.
 * - Validates check digits.
 * - Supports the alphanumeric CNPJ (Brazilian Federal Revenue, effective July 2026),
 *   where the first 12 positions may contain letters and the 2 check digits are numeric.
 */
export class Document {
  private constructor(
    public readonly value: string,
    public readonly type: DocumentType,
  ) {}

  static create(input: string): Document {
    const normalized = (input ?? '').toUpperCase().replace(/[.\-/\s]/g, '');

    if (normalized.length === 11) {
      if (!Document.isValidCpf(normalized)) {
        throw new ValidationError(`Invalid CPF: ${input}`);
      }
      return new Document(normalized, DocumentType.CPF);
    }

    if (normalized.length === 14) {
      if (!Document.isValidCnpj(normalized)) {
        throw new ValidationError(`Invalid CNPJ: ${input}`);
      }
      return new Document(normalized, DocumentType.CNPJ);
    }

    throw new ValidationError(`Document must be a valid CPF or CNPJ: ${input}`);
  }

  static isValid(input: string): boolean {
    try {
      Document.create(input);
      return true;
    } catch {
      return false;
    }
  }

  get formatted(): string {
    if (this.type === DocumentType.CPF) {
      return this.value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    }
    return this.value.replace(/^(.{2})(.{3})(.{3})(.{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }

  equals(other: Document): boolean {
    return this.value === other.value;
  }

  private static isValidCpf(cpf: string): boolean {
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) {
      return false;
    }
    const digits = cpf.split('').map(Number);
    const checkDigit = (length: number): number => {
      let sum = 0;
      for (let i = 0; i < length; i++) {
        sum += digits[i] * (length + 1 - i);
      }
      const remainder = (sum * 10) % 11;
      return remainder === 10 ? 0 : remainder;
    };
    return checkDigit(9) === digits[9] && checkDigit(10) === digits[10];
  }

  private static isValidCnpj(cnpj: string): boolean {
    if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) {
      return false;
    }
    // Character value = ASCII code - 48 (digits 0-9 => 0-9, letters A-Z => 17-42).
    const values = cnpj.split('').map((c) => c.charCodeAt(0) - 48);
    const checkDigit = (length: number): number => {
      const weights =
        length === 12
          ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
          : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const sum = weights.reduce((acc, weight, i) => acc + values[i] * weight, 0);
      const remainder = sum % 11;
      return remainder < 2 ? 0 : 11 - remainder;
    };
    return checkDigit(12) === values[12] && checkDigit(13) === values[13];
  }
}
