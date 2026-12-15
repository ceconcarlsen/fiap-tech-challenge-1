import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { FakeTransactionManager, InMemoryEventPublisher } from '../../../shared/testing/fakes';
import { PartService } from '../../catalog/application/part.service';
import { RepairServiceCatalog } from '../../catalog/application/repair-service.service';
import { PartType } from '../../catalog/domain/part';
import {
  InMemoryPartRepository,
  InMemoryRepairServiceRepository,
} from '../../catalog/testing/in-memory-catalog.repositories';
import { CustomerService } from '../../registry/application/customer.service';
import { VehicleService } from '../../registry/application/vehicle.service';
import {
  InMemoryCustomerRepository,
  InMemoryVehicleRepository,
} from '../../registry/testing/in-memory-registry.repositories';
import { ServiceOrder } from '../domain/service-order';
import { ServiceOrderStatus as S } from '../domain/service-order-status';
import { InMemoryServiceOrderRepository } from '../testing/in-memory-service-order.repository';
import { OpenServiceOrderUseCase } from './open-service-order.use-case';
import { OrderItemResolver } from './order-item-resolver';
import { ServiceOrderUnitOfWork } from './service-order-unit-of-work';
import { ServiceOrderQueries } from './service-order.queries';
import {
  AddItemsUseCase,
  CompleteServiceOrderUseCase,
  Decision,
  DecideBudgetUseCase,
  DeliverVehicleUseCase,
  IssueBudgetUseCase,
  StartDiagnosisUseCase,
} from './workflow.use-cases';

const CPF = '529.982.247-25';
const OTHER_CPF = '390.533.447-05';

describe('Service order use cases', () => {
  let orders: InMemoryServiceOrderRepository;
  let partRepo: InMemoryPartRepository;
  let events: InMemoryEventPublisher;
  let transactions: FakeTransactionManager;
  let customers: CustomerService;
  let catalog: RepairServiceCatalog;
  let parts: PartService;

  let openOrder: OpenServiceOrderUseCase;
  let addItems: AddItemsUseCase;
  let startDiagnosis: StartDiagnosisUseCase;
  let issueBudget: IssueBudgetUseCase;
  let decideBudget: DecideBudgetUseCase;
  let complete: CompleteServiceOrderUseCase;
  let deliver: DeliverVehicleUseCase;
  let queries: ServiceOrderQueries;

  let oilChangeId: string;
  let alignmentId: string;
  let oilId: string;

  const vehicle = { licensePlate: 'BRA2E19', brand: 'VW', model: 'Gol', year: 2019 };

  beforeEach(async () => {
    orders = new InMemoryServiceOrderRepository();
    partRepo = new InMemoryPartRepository();
    events = new InMemoryEventPublisher();
    transactions = new FakeTransactionManager();
    const customerRepo = new InMemoryCustomerRepository();
    customers = new CustomerService(customerRepo);
    const vehicles = new VehicleService(new InMemoryVehicleRepository(), customerRepo);
    catalog = new RepairServiceCatalog(new InMemoryRepairServiceRepository());
    parts = new PartService(partRepo, transactions, events);

    const unitOfWork = new ServiceOrderUnitOfWork(orders, transactions, events);
    const resolver = new OrderItemResolver(catalog, parts);
    openOrder = new OpenServiceOrderUseCase(customers, vehicles, resolver, unitOfWork);
    addItems = new AddItemsUseCase(unitOfWork, resolver);
    startDiagnosis = new StartDiagnosisUseCase(unitOfWork);
    issueBudget = new IssueBudgetUseCase(unitOfWork);
    decideBudget = new DecideBudgetUseCase(unitOfWork, parts, customers);
    complete = new CompleteServiceOrderUseCase(unitOfWork);
    deliver = new DeliverVehicleUseCase(unitOfWork);
    queries = new ServiceOrderQueries(orders, unitOfWork, customers, vehicles);

    await customers.create({ name: 'Maria', document: CPF });
    await customers.create({ name: 'João', document: OTHER_CPF });
    oilChangeId = (await catalog.create({ name: 'Troca de óleo', price: Money.fromReais(120) })).id;
    alignmentId = (await catalog.create({ name: 'Alinhamento', price: Money.fromReais(80) })).id;
    oilId = (
      await parts.create({
        sku: 'OLEO-5W30',
        name: 'Óleo 5W30 1L',
        type: PartType.SUPPLY,
        price: Money.fromReais(45.5),
        stockQuantity: 10,
        minimumStock: 4,
      })
    ).id;
  });

  const openDefault = (): Promise<ServiceOrder> =>
    openOrder.execute({
      customerDocument: CPF,
      vehicle,
      services: [{ serviceId: oilChangeId }],
      parts: [{ partId: oilId, quantity: 4 }],
    });

  const toAwaitingApproval = async (): Promise<ServiceOrder> => {
    const order = await openDefault();
    await startDiagnosis.execute(order.id);
    return issueBudget.execute(order.id);
  };

  describe('opening', () => {
    it('identifies the customer by document, registers the vehicle and adds the items', async () => {
      const order = await openDefault();

      expect(order.number).toBe(1);
      expect(order.status).toBe(S.RECEIVED);
      expect(order.services.map((s) => s.name)).toEqual(['Troca de óleo']);
      expect(order.parts[0].quantity).toBe(4);
      expect(order.estimatedTotal.reais).toBe(302);
      expect(events.names()).toContain('ServiceOrderOpened');
      expect(transactions.runs).toBeGreaterThan(0);
    });

    it('reuses the vehicle on a second visit', async () => {
      const first = await openDefault();
      const second = await openOrder.execute({ customerDocument: '52998224725', vehicle });
      expect(second.vehicleId).toBe(first.vehicleId);
      expect(second.number).toBe(2);
    });

    it('requires a registered customer', async () => {
      await expect(
        openOrder.execute({ customerDocument: '11.222.333/0001-81', vehicle }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('refuses parts without enough stock at quotation time', async () => {
      await expect(
        openOrder.execute({
          customerDocument: CPF,
          vehicle,
          parts: [{ partId: oilId, quantity: 11 }],
        }),
      ).rejects.toBeInstanceOf(BusinessRuleError);
      expect(await orders.list()).toHaveLength(0);
    });

    it('refuses inactive services', async () => {
      await catalog.update(alignmentId, {
        name: 'Alinhamento',
        price: Money.fromReais(80),
        active: false,
      });
      await expect(
        openOrder.execute({
          customerDocument: CPF,
          vehicle,
          services: [{ serviceId: alignmentId }],
        }),
      ).rejects.toBeInstanceOf(BusinessRuleError);
    });
  });

  describe('diagnosis and budget', () => {
    it('adds items found during the diagnosis and issues the budget', async () => {
      const order = await openDefault();
      await startDiagnosis.execute(order.id);
      await addItems.execute(order.id, {
        services: [{ serviceId: alignmentId }],
        parts: [{ partId: oilId, quantity: 1 }],
      });
      const quoted = await issueBudget.execute(order.id);

      expect(quoted.status).toBe(S.AWAITING_APPROVAL);
      // 120 + 80 + 5 x 45.50
      expect(quoted.budget?.total.reais).toBe(427.5);
      expect(events.names()).toEqual(expect.arrayContaining(['DiagnosisStarted', 'BudgetIssued']));
    });

    it('validates accumulated stock when adding the same part again', async () => {
      const order = await openDefault();
      await expect(
        addItems.execute(order.id, { parts: [{ partId: oilId, quantity: 7 }] }),
      ).rejects.toBeInstanceOf(BusinessRuleError);
    });

    it('fails for unknown orders', async () => {
      await expect(startDiagnosis.execute('missing')).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('budget decision', () => {
    it('approval starts execution and withdraws the parts from stock', async () => {
      const order = await toAwaitingApproval();
      const approved = await decideBudget.execute(order.id, Decision.APPROVE);

      expect(approved.status).toBe(S.IN_PROGRESS);
      expect((await parts.get(oilId)).stockQuantity).toBe(6);
      expect(events.names()).toEqual(
        expect.arrayContaining(['BudgetApproved', 'ServiceExecutionStarted', 'PartWithdrawn']),
      );
    });

    it('rolls back the approval when the stock was consumed meanwhile', async () => {
      const order = await toAwaitingApproval();
      // another order consumed the oil after the budget was issued
      await parts.withdrawForServiceOrder('other-order', [{ partId: oilId, quantity: 8 }]);

      await expect(decideBudget.execute(order.id, Decision.APPROVE)).rejects.toBeInstanceOf(
        BusinessRuleError,
      );
      expect((await orders.findById(order.id))?.status).toBe(S.AWAITING_APPROVAL);
    });

    it('rejection closes the order and keeps the stock', async () => {
      const order = await toAwaitingApproval();
      const rejected = await decideBudget.execute(order.id, Decision.REJECT);
      expect(rejected.status).toBe(S.COMPLETED);
      expect((await parts.get(oilId)).stockQuantity).toBe(10);
    });

    it('lets the owner decide through the public API', async () => {
      const order = await toAwaitingApproval();
      const approved = await decideBudget.execute(order.id, Decision.APPROVE, '529.982.247-25');
      expect(approved.status).toBe(S.IN_PROGRESS);
    });

    it.each([OTHER_CPF, 'not-a-document'])(
      'hides the order from other documents (%s)',
      async (document) => {
        const order = await toAwaitingApproval();
        await expect(
          decideBudget.execute(order.id, Decision.APPROVE, document),
        ).rejects.toBeInstanceOf(NotFoundError);
      },
    );
  });

  describe('execution, delivery and queries', () => {
    it('runs the whole flow and reports the execution time', async () => {
      jest.useFakeTimers({ now: new Date('2026-12-15T08:00:00Z') });
      try {
        const order = await toAwaitingApproval();
        await decideBudget.execute(order.id, Decision.APPROVE);
        jest.setSystemTime(new Date('2026-12-15T09:30:00Z'));
        await complete.execute(order.id);
        const delivered = await deliver.execute(order.id);
        expect(delivered.status).toBe(S.DELIVERED);

        const report = await queries.executionTimeReport();
        expect(report.executedOrders).toBe(1);
        expect(report.averageExecutionMinutes).toBe(90);
        expect(report.byService).toEqual([
          {
            serviceId: oilChangeId,
            name: 'Troca de óleo',
            executedOrders: 1,
            averageExecutionMinutes: 90,
          },
        ]);
      } finally {
        jest.useRealTimers();
      }
    });

    it('returns an empty report when nothing was executed', async () => {
      expect(await queries.executionTimeReport()).toEqual({
        executedOrders: 0,
        averageExecutionMinutes: null,
        byService: [],
      });
    });

    it('lists, details and tracks orders', async () => {
      const order = await openDefault();
      expect(await queries.list({ status: S.RECEIVED })).toHaveLength(1);
      expect(await queries.list({ status: S.DELIVERED })).toHaveLength(0);

      const details = await queries.details(order.id);
      expect(details.customer.name).toBe('Maria');
      expect(details.vehicle.licensePlate.value).toBe('BRA2E19');

      expect((await queries.track(order.id, CPF)).order.id).toBe(order.id);
      await expect(queries.track(order.id, OTHER_CPF)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('detects concurrent changes on the same order', async () => {
      const order = await openDefault();
      const copyA = await orders.findById(order.id);
      const copyB = await orders.findById(order.id);
      copyA!.startDiagnosis();
      await orders.save(copyA!);
      copyB!.startDiagnosis();
      await expect(orders.save(copyB!)).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
