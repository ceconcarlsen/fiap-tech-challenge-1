import { Injectable } from '@nestjs/common';
import { EventPublisher } from '../../../shared/application/event-publisher';
import { TransactionManager } from '../../../shared/application/transaction-manager';
import { DomainEvent } from '../../../shared/domain/domain-event';
import { NotFoundError } from '../../../shared/domain/errors';
import { ServiceOrder } from '../domain/service-order';
import { ServiceOrderRepository } from '../domain/service-order.repository';

export type OrderAction = (order: ServiceOrder) => Promise<DomainEvent[] | void> | void;

/**
 * Loads a service order, applies a business action and saves it in a single transaction.
 * Domain events (from the order and from other aggregates touched by the action) are
 * published only after the commit succeeds.
 */
@Injectable()
export class ServiceOrderUnitOfWork {
  constructor(
    private readonly orders: ServiceOrderRepository,
    private readonly transactions: TransactionManager,
    private readonly events: EventPublisher,
  ) {}

  async load(id: string): Promise<ServiceOrder> {
    const order = await this.orders.findById(id);
    if (!order) {
      throw new NotFoundError('Service order', id);
    }
    return order;
  }

  async execute(id: string, action: OrderAction): Promise<ServiceOrder> {
    const { order, extraEvents } = await this.transactions.run(async () => {
      const loaded = await this.load(id);
      const extra = (await action(loaded)) ?? [];
      await this.orders.save(loaded);
      return { order: loaded, extraEvents: extra };
    });
    await this.events.publish([...order.pullEvents(), ...extraEvents]);
    return order;
  }

  async create(work: () => Promise<ServiceOrder>): Promise<ServiceOrder> {
    const order = await this.transactions.run(async () => {
      const created = await work();
      await this.orders.save(created);
      return created;
    });
    await this.events.publish(order.pullEvents());
    return order;
  }
}
