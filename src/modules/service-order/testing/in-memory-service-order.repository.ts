import { ConflictError } from '../../../shared/domain/errors';
import { ServiceOrder } from '../domain/service-order';
import { ServiceOrderStatus } from '../domain/service-order-status';
import { ServiceOrderRepository } from '../domain/service-order.repository';

const clone = (order: ServiceOrder, version: number, number: number): ServiceOrder =>
  ServiceOrder.restore({
    id: order.id,
    number,
    customerId: order.customerId,
    vehicleId: order.vehicleId,
    status: order.status,
    notes: order.notes,
    services: [...order.services],
    parts: [...order.parts],
    budget: order.budget,
    history: [...order.history],
    createdAt: order.createdAt,
    version,
  });

/** In-memory adapter with the same numbering and optimistic locking rules as the database. */
export class InMemoryServiceOrderRepository extends ServiceOrderRepository {
  private readonly rows = new Map<string, ServiceOrder>();
  private sequence = 0;

  async save(order: ServiceOrder): Promise<void> {
    const stored = this.rows.get(order.id);
    if (stored && stored.version !== order.version) {
      throw new ConflictError('Service order was modified by another operation');
    }
    const version = stored ? order.version + 1 : order.version;
    const number = order.number ?? ++this.sequence;
    order.markPersisted(version, number);
    this.rows.set(order.id, clone(order, version, number));
  }

  async findById(id: string): Promise<ServiceOrder | null> {
    const row = this.rows.get(id);
    return row ? clone(row, row.version, row.number as number) : null;
  }

  async list(filter?: {
    status?: ServiceOrderStatus;
    customerId?: string;
  }): Promise<ServiceOrder[]> {
    return [...this.rows.values()]
      .filter((o) => !filter?.status || o.status === filter.status)
      .filter((o) => !filter?.customerId || o.customerId === filter.customerId)
      .map((o) => clone(o, o.version, o.number as number));
  }

  async listExecuted(): Promise<ServiceOrder[]> {
    return (await this.list()).filter((o) =>
      o.history.some((h) => h.status === ServiceOrderStatus.IN_PROGRESS),
    );
  }
}
