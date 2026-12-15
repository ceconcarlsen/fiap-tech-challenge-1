import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { Part, PartType } from './part';
import { RepairService } from './repair-service';

describe('RepairService', () => {
  it('creates an active service by default', () => {
    const service = RepairService.create({
      name: ' Troca de óleo ',
      description: '  ',
      price: Money.fromReais(120),
      estimatedMinutes: 45,
    });
    expect(service.name).toBe('Troca de óleo');
    expect(service.description).toBeNull();
    expect(service.price.cents).toBe(12000);
    expect(service.estimatedMinutes).toBe(45);
    expect(service.active).toBe(true);
  });

  it.each([0, -5, 1.5])('rejects estimated minutes %p', (estimatedMinutes) => {
    expect(() =>
      RepairService.create({ name: 'X', price: Money.zero(), estimatedMinutes }),
    ).toThrow(ValidationError);
  });

  it('requires a name', () => {
    expect(() => RepairService.create({ name: '', price: Money.zero() })).toThrow(ValidationError);
  });

  it('can be deactivated', () => {
    const service = RepairService.create({ name: 'Alinhamento', price: Money.fromReais(80) });
    service.update({ name: 'Alinhamento', price: Money.fromReais(90), active: false });
    expect(service.active).toBe(false);
    expect(service.price.reais).toBe(90);
  });
});

describe('Part', () => {
  const newPart = (stockQuantity = 10, minimumStock = 3): Part =>
    Part.create({
      sku: ' oleo-5w30 ',
      name: 'Óleo 5W30',
      type: PartType.SUPPLY,
      price: Money.fromReais(45.9),
      stockQuantity,
      minimumStock,
    });

  it('creates a part with a normalized SKU', () => {
    const part = newPart();
    expect(part.sku).toBe('OLEO-5W30');
    expect(part.stockQuantity).toBe(10);
    expect(part.version).toBe(0);
    expect(part.isBelowMinimum).toBe(false);
  });

  it('withdraws stock and records the event', () => {
    const part = newPart();
    part.withdraw(4, 'os-1');
    expect(part.stockQuantity).toBe(6);
    expect(part.pullEvents().map((e) => e.name)).toEqual(['PartWithdrawn']);
  });

  it('alerts when the stock reaches the minimum', () => {
    const part = newPart(5, 3);
    part.withdraw(2, 'os-1');
    expect(part.isBelowMinimum).toBe(true);
    expect(part.pullEvents().map((e) => e.name)).toEqual([
      'PartWithdrawn',
      'PartStockBelowMinimum',
    ]);
  });

  it('never lets the stock become negative', () => {
    const part = newPart(2);
    expect(part.hasAvailable(3)).toBe(false);
    expect(() => part.withdraw(3, 'os-1')).toThrow(BusinessRuleError);
    expect(part.stockQuantity).toBe(2);
  });

  it('restocks', () => {
    const part = newPart(0);
    part.restock(20);
    expect(part.stockQuantity).toBe(20);
    expect(part.pullEvents().map((e) => e.name)).toEqual(['PartRestocked']);
  });

  it.each([0, -1, 1.5])('rejects movement quantity %p', (quantity) => {
    const part = newPart();
    expect(() => part.restock(quantity)).toThrow(ValidationError);
    expect(() => part.withdraw(quantity, 'os')).toThrow(ValidationError);
  });

  it('validates creation data', () => {
    const base = { sku: 'X', name: 'X', type: PartType.PART, price: Money.zero(), minimumStock: 0 };
    expect(() => Part.create({ ...base, sku: ' ', stockQuantity: 0 })).toThrow(ValidationError);
    expect(() => Part.create({ ...base, stockQuantity: -1 })).toThrow(ValidationError);
    expect(() => Part.create({ ...base, name: '', stockQuantity: 0 })).toThrow(ValidationError);
    expect(() => Part.create({ ...base, minimumStock: -1, stockQuantity: 0 })).toThrow(
      ValidationError,
    );
    expect(() => Part.create({ ...base, type: 'OTHER' as PartType, stockQuantity: 0 })).toThrow(
      ValidationError,
    );
  });

  it('updates descriptive data without touching the stock', () => {
    const part = newPart();
    part.update({
      name: 'Óleo 5W40',
      type: PartType.SUPPLY,
      price: Money.fromReais(50),
      minimumStock: 5,
    });
    expect(part.name).toBe('Óleo 5W40');
    expect(part.minimumStock).toBe(5);
    expect(part.stockQuantity).toBe(10);
    expect(part.type).toBe(PartType.SUPPLY);
  });
});
