import { randomUUID } from 'node:crypto';
import { ValidationError } from '../../../shared/domain/errors';
import { Document } from '../../../shared/domain/value-objects/document';

export interface CustomerProps {
  id: string;
  name: string;
  document: Document;
  email?: string | null;
  phone?: string | null;
}

export interface CustomerData {
  name: string;
  email?: string | null;
  phone?: string | null;
}

/** Customer of the repair shop, identified by CPF or CNPJ. */
export class Customer {
  private constructor(private props: CustomerProps) {}

  static create(data: CustomerData & { document: string }): Customer {
    return new Customer({
      id: randomUUID(),
      document: Document.create(data.document),
      ...Customer.validate(data),
    });
  }

  static restore(props: CustomerProps): Customer {
    return new Customer(props);
  }

  update(data: CustomerData): void {
    this.props = { ...this.props, ...Customer.validate(data) };
  }

  private static validate(data: CustomerData): CustomerData {
    const name = data.name?.trim();
    if (!name) {
      throw new ValidationError('Customer name is required');
    }
    return {
      name,
      email: data.email?.trim().toLowerCase() || null,
      phone: data.phone?.trim() || null,
    };
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get document(): Document {
    return this.props.document;
  }
  get email(): string | null {
    return this.props.email ?? null;
  }
  get phone(): string | null {
    return this.props.phone ?? null;
  }
}
