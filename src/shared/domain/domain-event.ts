/** Something relevant that happened in the domain, named in the past tense. */
export interface DomainEvent {
  readonly name: string;
  readonly occurredAt: Date;
  readonly payload: Record<string, unknown>;
}

/** Aggregate root: records domain events that are published after persistence. */
export abstract class AggregateRoot {
  private events: DomainEvent[] = [];

  protected recordEvent(
    name: string,
    payload: Record<string, unknown>,
    occurredAt = new Date(),
  ): void {
    this.events.push({ name, payload, occurredAt });
  }

  /** Returns and clears the pending events. */
  pullEvents(): DomainEvent[] {
    const pending = this.events;
    this.events = [];
    return pending;
  }
}
