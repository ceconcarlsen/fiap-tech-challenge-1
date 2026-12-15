import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../shared/domain/errors';
import { Document } from '../../../shared/domain/value-objects/document';
import { PartService } from '../../catalog/application/part.service';
import { CustomerService } from '../../registry/application/customer.service';
import { ServiceOrder } from '../domain/service-order';
import { OrderItemResolver, RequestedItems } from './order-item-resolver';
import { ServiceOrderUnitOfWork } from './service-order-unit-of-work';

/** Recebida -> Em diagnóstico */
@Injectable()
export class StartDiagnosisUseCase {
  constructor(private readonly unitOfWork: ServiceOrderUnitOfWork) {}

  execute(id: string): Promise<ServiceOrder> {
    return this.unitOfWork.execute(id, (order) => order.startDiagnosis());
  }
}

/** Adds services, parts and supplies found during the diagnosis. */
@Injectable()
export class AddItemsUseCase {
  constructor(
    private readonly unitOfWork: ServiceOrderUnitOfWork,
    private readonly items: OrderItemResolver,
  ) {}

  execute(id: string, items: RequestedItems): Promise<ServiceOrder> {
    return this.unitOfWork.execute(id, (order) => this.items.addTo(order, items));
  }
}

/** Em diagnóstico -> Aguardando aprovação: generates the budget and makes it available. */
@Injectable()
export class IssueBudgetUseCase {
  constructor(private readonly unitOfWork: ServiceOrderUnitOfWork) {}

  execute(id: string): Promise<ServiceOrder> {
    return this.unitOfWork.execute(id, (order) => {
      order.issueBudget();
    });
  }
}

export enum Decision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

/**
 * Registers the customer's decision on the budget.
 * Approval -> Em execução, withdrawing the parts from stock in the same transaction:
 * if any part is short, nothing is changed. Rejection -> Finalizada (no work done).
 *
 * When `customerDocument` is given (public API), the order must belong to that customer.
 */
@Injectable()
export class DecideBudgetUseCase {
  constructor(
    private readonly unitOfWork: ServiceOrderUnitOfWork,
    private readonly parts: PartService,
    private readonly customers: CustomerService,
  ) {}

  async execute(id: string, decision: Decision, customerDocument?: string): Promise<ServiceOrder> {
    if (customerDocument !== undefined) {
      await assertOwnership(this.customers, await this.unitOfWork.load(id), customerDocument);
    }
    return this.unitOfWork.execute(id, async (order) => {
      if (decision === Decision.REJECT) {
        order.rejectBudget();
        return [];
      }
      order.approveBudget();
      return this.parts.withdrawForServiceOrder(
        order.id,
        order.parts.map((p) => ({ partId: p.partId, quantity: p.quantity })),
      );
    });
  }
}

/** Em execução -> Finalizada */
@Injectable()
export class CompleteServiceOrderUseCase {
  constructor(private readonly unitOfWork: ServiceOrderUnitOfWork) {}

  execute(id: string): Promise<ServiceOrder> {
    return this.unitOfWork.execute(id, (order) => order.complete());
  }
}

/** Finalizada -> Entregue */
@Injectable()
export class DeliverVehicleUseCase {
  constructor(private readonly unitOfWork: ServiceOrderUnitOfWork) {}

  execute(id: string): Promise<ServiceOrder> {
    return this.unitOfWork.execute(id, (order) => order.deliver());
  }
}

/**
 * Customers only see their own orders. A mismatch is reported as "not found" so the public
 * API does not reveal which order ids exist.
 */
export async function assertOwnership(
  customers: CustomerService,
  order: ServiceOrder,
  customerDocument: string,
): Promise<void> {
  const document = Document.isValid(customerDocument)
    ? Document.create(customerDocument).value
    : null;
  const owner = await customers.get(order.customerId);
  if (!document || owner.document.value !== document) {
    throw new NotFoundError('Service order', order.id);
  }
}
