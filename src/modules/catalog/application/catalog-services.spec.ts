import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { FakeTransactionManager, InMemoryEventPublisher } from '../../../shared/testing/fakes';
import { PartType } from '../domain/part';
import {
  InMemoryPartRepository,
  InMemoryRepairServiceRepository,
} from '../testing/in-memory-catalog.repositories';
import { PartService } from './part.service';
import { RepairServiceCatalog } from './repair-service.service';

describe('RepairServiceCatalog', () => {
  let catalog: RepairServiceCatalog;

  beforeEach(() => {
    catalog = new RepairServiceCatalog(new InMemoryRepairServiceRepository());
  });

  it('runs the full CRUD', async () => {
    const created = await catalog.create({ name: 'Alinhamento', price: Money.fromReais(80) });
    expect((await catalog.get(created.id)).name).toBe('Alinhamento');
    expect(await catalog.list()).toHaveLength(1);

    await catalog.update(created.id, { name: 'Alinhamento 3D', price: Money.fromReais(100) });
    expect((await catalog.get(created.id)).name).toBe('Alinhamento 3D');

    await catalog.delete(created.id);
    await expect(catalog.get(created.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('does not allow duplicated names (case insensitive)', async () => {
    await catalog.create({ name: 'Alinhamento', price: Money.zero() });
    await expect(
      catalog.create({ name: 'ALINHAMENTO', price: Money.zero() }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('only offers active services', async () => {
    const service = await catalog.create({ name: 'Polimento', price: Money.zero(), active: false });
    await expect(catalog.getActive(service.id)).rejects.toBeInstanceOf(BusinessRuleError);
    expect(await catalog.list({ onlyActive: true })).toHaveLength(0);
  });
});

describe('PartService', () => {
  let repository: InMemoryPartRepository;
  let events: InMemoryEventPublisher;
  let parts: PartService;
  const data = {
    sku: 'PAST-FREIO',
    name: 'Pastilha de freio',
    type: PartType.PART,
    price: Money.fromReais(150),
    stockQuantity: 5,
    minimumStock: 2,
  };

  beforeEach(() => {
    repository = new InMemoryPartRepository();
    events = new InMemoryEventPublisher();
    parts = new PartService(repository, new FakeTransactionManager(), events);
  });

  it('runs the full CRUD', async () => {
    const part = await parts.create(data);
    expect(await parts.list()).toHaveLength(1);

    const updated = await parts.update(part.id, { ...data, name: 'Pastilha dianteira' });
    expect(updated.name).toBe('Pastilha dianteira');

    await parts.delete(part.id);
    await expect(parts.get(part.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('does not allow duplicated SKUs', async () => {
    await parts.create(data);
    await expect(parts.create(data)).rejects.toBeInstanceOf(ConflictError);
  });

  it('restocks and publishes the event', async () => {
    const part = await parts.create(data);
    const restocked = await parts.restock(part.id, 10);
    expect(restocked.stockQuantity).toBe(15);
    expect(events.names()).toEqual(['PartRestocked']);
  });

  it('withdraws stock for a service order and returns the events', async () => {
    const part = await parts.create(data);
    const result = await parts.withdrawForServiceOrder('os-1', [{ partId: part.id, quantity: 3 }]);
    expect((await parts.get(part.id)).stockQuantity).toBe(2);
    expect(result.map((e) => e.name)).toEqual(['PartWithdrawn', 'PartStockBelowMinimum']);
    expect(await parts.list({ belowMinimum: true })).toHaveLength(1);
  });

  it('fails when the stock is insufficient', async () => {
    const part = await parts.create(data);
    await expect(
      parts.withdrawForServiceOrder('os-1', [{ partId: part.id, quantity: 6 }]),
    ).rejects.toBeInstanceOf(BusinessRuleError);
  });

  it('detects concurrent changes (optimistic locking)', async () => {
    const created = await parts.create(data);
    const first = await repository.findById(created.id);
    const second = await repository.findById(created.id);
    first!.withdraw(1, 'os-1');
    await repository.save(first!);
    second!.withdraw(1, 'os-2');
    await expect(repository.save(second!)).rejects.toBeInstanceOf(ConflictError);
  });
});
