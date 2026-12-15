import { ValidationError } from '../errors';
import { Document, DocumentType } from './document';

describe('Document (CPF/CNPJ)', () => {
  describe('CPF', () => {
    it.each(['529.982.247-25', '52998224725'])('accepts valid CPF %s', (input) => {
      const doc = Document.create(input);
      expect(doc.type).toBe(DocumentType.CPF);
      expect(doc.value).toBe('52998224725');
      expect(doc.formatted).toBe('529.982.247-25');
    });

    it.each(['529.982.247-24', '111.111.111-11', '00000000000', '5299822472A'])(
      'rejects invalid CPF %s',
      (input) => {
        expect(() => Document.create(input)).toThrow(ValidationError);
      },
    );
  });

  describe('CNPJ', () => {
    it('accepts a valid numeric CNPJ', () => {
      const doc = Document.create('11.222.333/0001-81');
      expect(doc.type).toBe(DocumentType.CNPJ);
      expect(doc.value).toBe('11222333000181');
      expect(doc.formatted).toBe('11.222.333/0001-81');
    });

    it('accepts a valid alphanumeric CNPJ (new Federal Revenue format)', () => {
      const doc = Document.create('12.abc.345/01de-35');
      expect(doc.type).toBe(DocumentType.CNPJ);
      expect(doc.value).toBe('12ABC34501DE35');
    });

    it.each(['11.222.333/0001-82', '00.000.000/0000-00', '12.ABC.345/01DE-3A'])(
      'rejects invalid CNPJ %s',
      (input) => {
        expect(() => Document.create(input)).toThrow(ValidationError);
      },
    );
  });

  it.each(['', '123', '1234567890123456'])('rejects invalid length "%s"', (input) => {
    expect(() => Document.create(input)).toThrow(ValidationError);
  });

  it('isValid does not throw', () => {
    expect(Document.isValid('529.982.247-25')).toBe(true);
    expect(Document.isValid('123')).toBe(false);
  });

  it('compares by value', () => {
    expect(Document.create('529.982.247-25').equals(Document.create('52998224725'))).toBe(true);
  });
});
