import { DomainEvent } from '../domain/domain-event';

/** Port used by use cases to publish domain events after a successful commit. */
export abstract class EventPublisher {
  abstract publish(events: DomainEvent[]): Promise<void>;
}
