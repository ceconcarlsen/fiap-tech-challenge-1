import { Injectable, Logger } from '@nestjs/common';
import { EventPublisher } from '../../application/event-publisher';
import { DomainEvent } from '../../domain/domain-event';

/**
 * MVP adapter: writes domain events to the application log. Being behind the
 * EventPublisher port, it can later be replaced by a message broker without
 * touching the domain or the use cases.
 */
@Injectable()
export class LoggingEventPublisher extends EventPublisher {
  private readonly logger = new Logger('DomainEvents');

  async publish(events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      this.logger.log(`${event.name} ${JSON.stringify(event.payload)}`);
    }
  }
}
