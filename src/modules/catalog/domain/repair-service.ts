import { randomUUID } from 'node:crypto';
import { ValidationError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';

export interface RepairServiceData {
  name: string;
  description?: string | null;
  price: Money;
  estimatedMinutes?: number | null;
  active?: boolean;
}

export interface RepairServiceProps extends RepairServiceData {
  id: string;
}

/** A service offered by the shop (e.g. oil change, wheel alignment), with its list price. */
export class RepairService {
  private constructor(private props: RepairServiceProps) {}

  static create(data: RepairServiceData): RepairService {
    return new RepairService({ id: randomUUID(), ...RepairService.validate(data) });
  }

  static restore(props: RepairServiceProps): RepairService {
    return new RepairService(props);
  }

  update(data: RepairServiceData): void {
    this.props = { ...this.props, ...RepairService.validate(data) };
  }

  private static validate(data: RepairServiceData): RepairServiceData {
    const name = data.name?.trim();
    if (!name) {
      throw new ValidationError('Service name is required');
    }
    const minutes = data.estimatedMinutes ?? null;
    if (minutes !== null && (!Number.isInteger(minutes) || minutes <= 0)) {
      throw new ValidationError('Estimated minutes must be a positive integer');
    }
    return {
      name,
      description: data.description?.trim() || null,
      price: data.price,
      estimatedMinutes: minutes,
      active: data.active ?? true,
    };
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string | null {
    return this.props.description ?? null;
  }
  get price(): Money {
    return this.props.price;
  }
  get estimatedMinutes(): number | null {
    return this.props.estimatedMinutes ?? null;
  }
  get active(): boolean {
    return this.props.active ?? true;
  }
}
