import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../shared/domain/domain-event';
import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';

export enum PartType {
  /** Part installed in the vehicle (e.g. brake pad, filter). */
  PART = 'PART',
  /** Supply consumed during the service (e.g. oil, coolant). */
  SUPPLY = 'SUPPLY',
}

export interface PartData {
  name: string;
  type: PartType;
  price: Money;
  minimumStock: number;
}

export interface PartProps extends PartData {
  id: string;
  sku: string;
  stockQuantity: number;
  /** Optimistic locking version, controlled by the repository. */
  version: number;
}

const assertPositiveQuantity = (quantity: number): void => {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ValidationError(`Quantity must be a positive integer: ${quantity}`);
  }
};

/**
 * Part or supply kept in stock. Aggregate root that protects the stock invariant:
 * the quantity on hand can never become negative.
 */
export class Part extends AggregateRoot {
  private constructor(private props: PartProps) {
    super();
  }

  static create(data: PartData & { sku: string; stockQuantity: number }): Part {
    const sku = data.sku?.trim().toUpperCase();
    if (!sku) {
      throw new ValidationError('SKU is required');
    }
    if (!Number.isInteger(data.stockQuantity) || data.stockQuantity < 0) {
      throw new ValidationError('Initial stock must be zero or a positive integer');
    }
    return new Part({
      id: randomUUID(),
      sku,
      stockQuantity: data.stockQuantity,
      version: 0,
      ...Part.validate(data),
    });
  }

  static restore(props: PartProps): Part {
    return new Part(props);
  }

  update(data: PartData): void {
    this.props = { ...this.props, ...Part.validate(data) };
  }

  /** Stock entry (purchase/receipt of goods). */
  restock(quantity: number): void {
    assertPositiveQuantity(quantity);
    this.props.stockQuantity += quantity;
    this.recordEvent('PartRestocked', { partId: this.id, quantity, stock: this.stockQuantity });
  }

  hasAvailable(quantity: number): boolean {
    return this.props.stockQuantity >= quantity;
  }

  /** Stock withdrawal for a service order. */
  withdraw(quantity: number, serviceOrderId: string): void {
    assertPositiveQuantity(quantity);
    if (!this.hasAvailable(quantity)) {
      throw new BusinessRuleError(
        `Insufficient stock for ${this.sku} (${this.name}): requested ${quantity}, available ${this.stockQuantity}`,
      );
    }
    this.props.stockQuantity -= quantity;
    this.recordEvent('PartWithdrawn', {
      partId: this.id,
      serviceOrderId,
      quantity,
      stock: this.stockQuantity,
    });
    if (this.isBelowMinimum) {
      this.recordEvent('PartStockBelowMinimum', {
        partId: this.id,
        sku: this.sku,
        stock: this.stockQuantity,
        minimumStock: this.minimumStock,
      });
    }
  }

  /** Called by the repository after an update was persisted. */
  markPersisted(newVersion: number): void {
    this.props.version = newVersion;
  }

  get isBelowMinimum(): boolean {
    return this.props.stockQuantity <= this.props.minimumStock;
  }

  private static validate(data: PartData): PartData {
    const name = data.name?.trim();
    if (!name) {
      throw new ValidationError('Part name is required');
    }
    if (!Object.values(PartType).includes(data.type)) {
      throw new ValidationError(`Invalid part type: ${data.type}`);
    }
    if (!Number.isInteger(data.minimumStock) || data.minimumStock < 0) {
      throw new ValidationError('Minimum stock must be zero or a positive integer');
    }
    return { name, type: data.type, price: data.price, minimumStock: data.minimumStock };
  }

  get id(): string {
    return this.props.id;
  }
  get sku(): string {
    return this.props.sku;
  }
  get name(): string {
    return this.props.name;
  }
  get type(): PartType {
    return this.props.type;
  }
  get price(): Money {
    return this.props.price;
  }
  get stockQuantity(): number {
    return this.props.stockQuantity;
  }
  get minimumStock(): number {
    return this.props.minimumStock;
  }
  get version(): number {
    return this.props.version;
  }
}
