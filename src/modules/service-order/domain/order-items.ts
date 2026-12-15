import { ValidationError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { ServiceOrderStatus } from './service-order-status';

/**
 * Line item of a service order. It is a snapshot: name and unit price are copied from the
 * catalog when the item is added, so later catalog price changes do not alter the budget.
 */
abstract class OrderLineItem {
  protected constructor(
    public readonly name: string,
    public readonly unitPrice: Money,
    public readonly quantity: number,
  ) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ValidationError(`Item quantity must be a positive integer: ${quantity}`);
    }
  }

  get total(): Money {
    return this.unitPrice.multiply(this.quantity);
  }
}

export class ServiceItem extends OrderLineItem {
  constructor(
    public readonly serviceId: string,
    name: string,
    unitPrice: Money,
    quantity = 1,
  ) {
    super(name, unitPrice, quantity);
  }

  withAddedQuantity(quantity: number): ServiceItem {
    return new ServiceItem(this.serviceId, this.name, this.unitPrice, this.quantity + quantity);
  }
}

export class PartItem extends OrderLineItem {
  constructor(
    public readonly partId: string,
    name: string,
    unitPrice: Money,
    quantity: number,
  ) {
    super(name, unitPrice, quantity);
  }

  withAddedQuantity(quantity: number): PartItem {
    return new PartItem(this.partId, this.name, this.unitPrice, this.quantity + quantity);
  }
}

export enum BudgetDecision {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** Budget (orçamento) issued to the customer for approval. */
export class Budget {
  constructor(
    public readonly total: Money,
    public readonly issuedAt: Date,
    public readonly decision: BudgetDecision | null = null,
    public readonly decidedAt: Date | null = null,
  ) {}

  decide(decision: BudgetDecision, at: Date): Budget {
    return new Budget(this.total, this.issuedAt, decision, at);
  }
}

export interface StatusChange {
  status: ServiceOrderStatus;
  changedAt: Date;
}
