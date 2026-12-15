import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { BudgetDecision, PartItem, ServiceItem } from './order-items';
import { ServiceOrder } from './service-order';
import { ServiceOrderStatus as S } from './service-order-status';

const at = (minutes: number): Date => new Date(Date.UTC(2026, 11, 15, 8, minutes));

const oilChange = new ServiceItem('svc-oil', 'Troca de óleo', Money.fromReais(120));
const alignment = new ServiceItem('svc-align', 'Alinhamento', Money.fromReais(80));
const oil = new PartItem('part-oil', 'Óleo 5W30 1L', Money.fromReais(45.5), 4);

const openOrder = (): ServiceOrder =>
  ServiceOrder.open({ customerId: 'c1', vehicleId: 'v1', notes: ' barulho no motor ' }, at(0));

/** Brings a new order to AWAITING_APPROVAL with one service and one part. */
const orderAwaitingApproval = (): ServiceOrder => {
  const order = openOrder();
  order.addService(oilChange);
  order.addPart(oil);
  order.startDiagnosis(at(5));
  order.issueBudget(at(20));
  return order;
};

describe('ServiceOrder aggregate', () => {
  describe('opening', () => {
    it('starts as RECEIVED with history and an opened event', () => {
      const order = openOrder();
      expect(order.status).toBe(S.RECEIVED);
      expect(order.notes).toBe('barulho no motor');
      expect(order.history).toEqual([{ status: S.RECEIVED, changedAt: at(0) }]);
      expect(order.number).toBeNull();
      expect(order.createdAt).toEqual(at(0));
      expect(order.pullEvents().map((e) => e.name)).toEqual(['ServiceOrderOpened']);
    });
  });

  describe('items and budget', () => {
    it('merges repeated items and computes the estimated total', () => {
      const order = openOrder();
      order.addService(oilChange);
      order.addService(alignment);
      order.addService(oilChange);
      order.addPart(oil);
      order.addPart(new PartItem('part-oil', 'Óleo 5W30 1L', Money.fromReais(45.5), 1));

      expect(order.services.map((s) => [s.serviceId, s.quantity])).toEqual([
        ['svc-oil', 2],
        ['svc-align', 1],
      ]);
      expect(order.parts[0].quantity).toBe(5);
      // 2 x 120 + 80 + 5 x 45.50 = 547.50
      expect(order.estimatedTotal.cents).toBe(54750);
    });

    it('rejects invalid item quantities', () => {
      expect(() => new PartItem('p', 'x', Money.zero(), 0)).toThrow(ValidationError);
    });

    it('generates the budget automatically when it is issued', () => {
      const order = openOrder();
      order.addService(oilChange);
      order.addPart(oil);
      order.startDiagnosis(at(5));
      const budget = order.issueBudget(at(20));

      expect(order.status).toBe(S.AWAITING_APPROVAL);
      expect(budget.total.cents).toBe(12000 + 4 * 4550);
      expect(budget.issuedAt).toEqual(at(20));
      expect(budget.decision).toBeNull();
      expect(order.pullEvents().map((e) => e.name)).toEqual([
        'ServiceOrderOpened',
        'DiagnosisStarted',
        'BudgetIssued',
      ]);
    });

    it('does not issue an empty budget', () => {
      const order = openOrder();
      order.startDiagnosis();
      expect(() => order.issueBudget()).toThrow(BusinessRuleError);
      expect(order.status).toBe(S.IN_DIAGNOSIS);
    });

    it('does not accept new items after the budget is issued', () => {
      const order = orderAwaitingApproval();
      expect(() => order.addService(alignment)).toThrow(BusinessRuleError);
      expect(() => order.addPart(oil)).toThrow(BusinessRuleError);
    });
  });

  describe('budget decision', () => {
    it('approval starts the execution', () => {
      const order = orderAwaitingApproval();
      order.pullEvents();
      order.approveBudget(at(30));

      expect(order.status).toBe(S.IN_PROGRESS);
      expect(order.budget?.decision).toBe(BudgetDecision.APPROVED);
      expect(order.budget?.decidedAt).toEqual(at(30));
      expect(order.pullEvents().map((e) => e.name)).toEqual([
        'BudgetApproved',
        'ServiceExecutionStarted',
      ]);
    });

    it('rejection closes the order without execution', () => {
      const order = orderAwaitingApproval();
      order.rejectBudget(at(30));

      expect(order.status).toBe(S.COMPLETED);
      expect(order.budget?.decision).toBe(BudgetDecision.REJECTED);
      expect(order.executionMinutes).toBeNull();
      expect(() => order.complete()).toThrow(BusinessRuleError);
    });

    it('cannot be decided twice or before the budget exists', () => {
      const order = orderAwaitingApproval();
      order.approveBudget();
      expect(() => order.approveBudget()).toThrow(BusinessRuleError);
      expect(() => order.rejectBudget()).toThrow(BusinessRuleError);
      expect(() => openOrder().approveBudget()).toThrow(BusinessRuleError);
    });
  });

  describe('full lifecycle and metrics', () => {
    it('goes from RECEIVED to DELIVERED and measures the execution time', () => {
      const order = orderAwaitingApproval();
      order.approveBudget(at(30));
      order.complete(at(30 + 95));
      order.deliver(at(30 + 120));

      expect(order.status).toBe(S.DELIVERED);
      expect(order.history.map((h) => h.status)).toEqual([
        S.RECEIVED,
        S.IN_DIAGNOSIS,
        S.AWAITING_APPROVAL,
        S.IN_PROGRESS,
        S.COMPLETED,
        S.DELIVERED,
      ]);
      expect(order.executionMinutes).toBe(95);
    });

    it('has no execution time while in progress', () => {
      const order = orderAwaitingApproval();
      order.approveBudget(at(30));
      expect(order.executionMinutes).toBeNull();
    });
  });

  describe('transition rules', () => {
    it.each([
      ['deliver a received order', (o: ServiceOrder) => o.deliver()],
      ['complete a received order', (o: ServiceOrder) => o.complete()],
      ['start diagnosis twice', (o: ServiceOrder) => (o.startDiagnosis(), o.startDiagnosis())],
      [
        'issue a budget before diagnosis',
        (o: ServiceOrder) => (o.addService(oilChange), o.issueBudget()),
      ],
    ])('does not allow to %s', (_, action) => {
      const order = openOrder();
      expect(() => action(order)).toThrow(BusinessRuleError);
    });

    it('a delivered order is final', () => {
      const order = orderAwaitingApproval();
      order.rejectBudget();
      order.deliver();
      expect(() => order.deliver()).toThrow(BusinessRuleError);
      expect(() => order.startDiagnosis()).toThrow(BusinessRuleError);
    });
  });

  it('restores state and tracks persistence metadata', () => {
    const order = openOrder();
    order.markPersisted(3, 42);
    const restored = ServiceOrder.restore({
      id: order.id,
      number: 42,
      customerId: order.customerId,
      vehicleId: order.vehicleId,
      status: order.status,
      notes: order.notes,
      services: [...order.services],
      parts: [...order.parts],
      budget: order.budget,
      history: [...order.history],
      createdAt: order.createdAt,
      version: order.version,
    });
    expect(restored.number).toBe(42);
    expect(restored.version).toBe(3);
    expect(restored.vehicleId).toBe('v1');
  });
});
