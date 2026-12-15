import { Injectable } from '@nestjs/common';
import { EventPublisher } from '../../../shared/application/event-publisher';
import { TransactionManager } from '../../../shared/application/transaction-manager';
import { DomainEvent } from '../../../shared/domain/domain-event';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { Part, PartData } from '../domain/part';
import { PartRepository } from '../domain/repositories';

export interface StockWithdrawal {
  partId: string;
  quantity: number;
}

@Injectable()
export class PartService {
  constructor(
    private readonly parts: PartRepository,
    private readonly transactions: TransactionManager,
    private readonly events: EventPublisher,
  ) {}

  async create(data: PartData & { sku: string; stockQuantity: number }): Promise<Part> {
    const part = Part.create(data);
    if (await this.parts.findBySku(part.sku)) {
      throw new ConflictError(`A part with SKU ${part.sku} already exists`);
    }
    await this.parts.save(part);
    return part;
  }

  list(filter?: { belowMinimum?: boolean }): Promise<Part[]> {
    return this.parts.list(filter);
  }

  async get(id: string): Promise<Part> {
    const part = await this.parts.findById(id);
    if (!part) {
      throw new NotFoundError('Part', id);
    }
    return part;
  }

  async update(id: string, data: PartData): Promise<Part> {
    const part = await this.get(id);
    part.update(data);
    await this.parts.save(part);
    return part;
  }

  async restock(id: string, quantity: number): Promise<Part> {
    const part = await this.transactions.run(async () => {
      const found = await this.get(id);
      found.restock(quantity);
      await this.parts.save(found);
      return found;
    });
    await this.events.publish(part.pullEvents());
    return part;
  }

  /**
   * Withdraws stock for a service order. Must be called inside the caller's transaction:
   * if any part is short (or was changed concurrently), the whole operation is rolled back.
   * Returns the domain events to be published by the caller after commit.
   */
  async withdrawForServiceOrder(
    serviceOrderId: string,
    items: StockWithdrawal[],
  ): Promise<DomainEvent[]> {
    const events: DomainEvent[] = [];
    for (const item of items) {
      const part = await this.get(item.partId);
      part.withdraw(item.quantity, serviceOrderId);
      await this.parts.save(part);
      events.push(...part.pullEvents());
    }
    return events;
  }

  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.parts.delete(id);
  }
}
