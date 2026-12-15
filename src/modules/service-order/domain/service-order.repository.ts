import { ServiceOrder } from './service-order';
import { ServiceOrderStatus } from './service-order-status';

export abstract class ServiceOrderRepository {
  /** Saves the whole aggregate with optimistic locking (ConflictError on stale version). */
  abstract save(order: ServiceOrder): Promise<void>;
  abstract findById(id: string): Promise<ServiceOrder | null>;
  abstract list(filter?: {
    status?: ServiceOrderStatus;
    customerId?: string;
  }): Promise<ServiceOrder[]>;
  /** Orders that went through execution and were completed (used by execution time metrics). */
  abstract listExecuted(): Promise<ServiceOrder[]>;
}
