import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../shared/domain/domain-event';
import { BusinessRuleError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { Budget, BudgetDecision, PartItem, ServiceItem, StatusChange } from './order-items';
import { ALLOWED_TRANSITIONS, EDITABLE_STATUSES, ServiceOrderStatus } from './service-order-status';

export interface ServiceOrderProps {
  id: string;
  number: number | null;
  customerId: string;
  vehicleId: string;
  status: ServiceOrderStatus;
  notes: string | null;
  services: ServiceItem[];
  parts: PartItem[];
  budget: Budget | null;
  history: StatusChange[];
  createdAt: Date;
  version: number;
}

/**
 * Service order aggregate (Ordem de Serviço).
 *
 * Consistency boundary for the items, the budget and the status. Every status change goes
 * through `transitionTo`, which enforces the allowed transitions and records the history used
 * to compute execution time. Status changes are a consequence of business actions
 * (startDiagnosis, issueBudget, approveBudget...), never set directly.
 */
export class ServiceOrder extends AggregateRoot {
  private constructor(private readonly props: ServiceOrderProps) {
    super();
  }

  static open(
    data: { customerId: string; vehicleId: string; notes?: string | null },
    now = new Date(),
  ): ServiceOrder {
    const order = new ServiceOrder({
      id: randomUUID(),
      number: null,
      customerId: data.customerId,
      vehicleId: data.vehicleId,
      status: ServiceOrderStatus.RECEIVED,
      notes: data.notes?.trim() || null,
      services: [],
      parts: [],
      budget: null,
      history: [{ status: ServiceOrderStatus.RECEIVED, changedAt: now }],
      createdAt: now,
      version: 0,
    });
    order.recordEvent(
      'ServiceOrderOpened',
      { serviceOrderId: order.id, customerId: data.customerId, vehicleId: data.vehicleId },
      now,
    );
    return order;
  }

  static restore(props: ServiceOrderProps): ServiceOrder {
    return new ServiceOrder(props);
  }

  // ---------- Items ----------

  addService(item: ServiceItem): void {
    this.assertEditable();
    const existing = this.props.services.findIndex((s) => s.serviceId === item.serviceId);
    if (existing >= 0) {
      this.props.services[existing] = this.props.services[existing].withAddedQuantity(
        item.quantity,
      );
    } else {
      this.props.services.push(item);
    }
  }

  addPart(item: PartItem): void {
    this.assertEditable();
    const existing = this.props.parts.findIndex((p) => p.partId === item.partId);
    if (existing >= 0) {
      this.props.parts[existing] = this.props.parts[existing].withAddedQuantity(item.quantity);
    } else {
      this.props.parts.push(item);
    }
  }

  /** Total computed from the current items (budget preview). */
  get estimatedTotal(): Money {
    return [...this.props.services, ...this.props.parts].reduce(
      (sum, item) => sum.add(item.total),
      Money.zero(),
    );
  }

  // ---------- Workflow ----------

  startDiagnosis(now = new Date()): void {
    this.transitionTo(ServiceOrderStatus.IN_DIAGNOSIS, now);
    this.recordEvent('DiagnosisStarted', { serviceOrderId: this.id }, now);
  }

  /** Generates the budget from services and parts and sends it to the customer. */
  issueBudget(now = new Date()): Budget {
    if (this.props.services.length === 0 && this.props.parts.length === 0) {
      throw new BusinessRuleError('A budget needs at least one service, part or supply');
    }
    this.transitionTo(ServiceOrderStatus.AWAITING_APPROVAL, now);
    this.props.budget = new Budget(this.estimatedTotal, now);
    this.recordEvent(
      'BudgetIssued',
      { serviceOrderId: this.id, totalCents: this.props.budget.total.cents },
      now,
    );
    return this.props.budget;
  }

  /** Customer approved the budget: the work starts (parts are withdrawn by the use case). */
  approveBudget(now = new Date()): void {
    this.decideBudget(BudgetDecision.APPROVED, ServiceOrderStatus.IN_PROGRESS, now);
    this.recordEvent('BudgetApproved', { serviceOrderId: this.id }, now);
    this.recordEvent('ServiceExecutionStarted', { serviceOrderId: this.id }, now);
  }

  /** Customer rejected the budget: no work is done and the order is closed. */
  rejectBudget(now = new Date()): void {
    this.decideBudget(BudgetDecision.REJECTED, ServiceOrderStatus.COMPLETED, now);
    this.recordEvent('BudgetRejected', { serviceOrderId: this.id }, now);
  }

  complete(now = new Date()): void {
    if (this.props.status !== ServiceOrderStatus.IN_PROGRESS) {
      throw this.invalidTransition(ServiceOrderStatus.COMPLETED);
    }
    this.transitionTo(ServiceOrderStatus.COMPLETED, now);
    this.recordEvent(
      'ServiceOrderCompleted',
      { serviceOrderId: this.id, executionMinutes: this.executionMinutes },
      now,
    );
  }

  deliver(now = new Date()): void {
    this.transitionTo(ServiceOrderStatus.DELIVERED, now);
    this.recordEvent('VehicleDelivered', { serviceOrderId: this.id }, now);
  }

  // ---------- Metrics ----------

  /** Time between the start of the execution and its completion, or null if not executed. */
  get executionMinutes(): number | null {
    const started = this.lastChangeTo(ServiceOrderStatus.IN_PROGRESS);
    const completed = this.lastChangeTo(ServiceOrderStatus.COMPLETED);
    if (!started || !completed || completed < started) {
      return null;
    }
    return Math.round((completed.getTime() - started.getTime()) / 60_000);
  }

  // ---------- Internals ----------

  private decideBudget(decision: BudgetDecision, next: ServiceOrderStatus, now: Date): void {
    if (this.props.status !== ServiceOrderStatus.AWAITING_APPROVAL || !this.props.budget) {
      throw new BusinessRuleError(
        `Budget can only be decided while awaiting approval (current status: ${this.props.status})`,
      );
    }
    this.transitionTo(next, now);
    this.props.budget = this.props.budget.decide(decision, now);
  }

  private transitionTo(next: ServiceOrderStatus, now: Date): void {
    if (!ALLOWED_TRANSITIONS[this.props.status].includes(next)) {
      throw this.invalidTransition(next);
    }
    this.props.status = next;
    this.props.history.push({ status: next, changedAt: now });
  }

  private invalidTransition(next: ServiceOrderStatus): BusinessRuleError {
    return new BusinessRuleError(
      `Service order cannot change from ${this.props.status} to ${next}`,
    );
  }

  private assertEditable(): void {
    if (!EDITABLE_STATUSES.includes(this.props.status)) {
      throw new BusinessRuleError(
        `Items can only be added before the budget is issued (current status: ${this.props.status})`,
      );
    }
  }

  private lastChangeTo(status: ServiceOrderStatus): Date | null {
    const entries = this.props.history.filter((h) => h.status === status);
    return entries.length ? entries[entries.length - 1].changedAt : null;
  }

  /** Called by the repository after the aggregate was persisted. */
  markPersisted(version: number, number: number): void {
    this.props.version = version;
    this.props.number = number;
  }

  // ---------- Accessors ----------

  get id(): string {
    return this.props.id;
  }
  get number(): number | null {
    return this.props.number;
  }
  get customerId(): string {
    return this.props.customerId;
  }
  get vehicleId(): string {
    return this.props.vehicleId;
  }
  get status(): ServiceOrderStatus {
    return this.props.status;
  }
  get notes(): string | null {
    return this.props.notes;
  }
  get services(): readonly ServiceItem[] {
    return [...this.props.services];
  }
  get parts(): readonly PartItem[] {
    return [...this.props.parts];
  }
  get budget(): Budget | null {
    return this.props.budget;
  }
  get history(): readonly StatusChange[] {
    return [...this.props.history];
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get version(): number {
    return this.props.version;
  }
}
