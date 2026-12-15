import { EventPublisher } from '../application/event-publisher';
import { TransactionManager } from '../application/transaction-manager';
import { DomainEvent } from '../domain/domain-event';

/** Runs the work directly (unit tests have no database). */
export class FakeTransactionManager extends TransactionManager {
  runs = 0;
  run<T>(work: () => Promise<T>): Promise<T> {
    this.runs++;
    return work();
  }
}

export class InMemoryEventPublisher extends EventPublisher {
  readonly published: DomainEvent[] = [];
  async publish(events: DomainEvent[]): Promise<void> {
    this.published.push(...events);
  }
  names(): string[] {
    return this.published.map((e) => e.name);
  }
}
