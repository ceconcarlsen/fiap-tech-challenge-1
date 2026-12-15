import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { Document } from '../../../shared/domain/value-objects/document';
import { Customer, CustomerData } from '../domain/customer';
import { CustomerRepository } from '../domain/repositories';

/**
 * Application service for the customer CRUD. Simple CRUD flows are grouped in one service;
 * the service order flow, which has real business rules, uses one class per use case.
 */
@Injectable()
export class CustomerService {
  constructor(private readonly customers: CustomerRepository) {}

  async create(data: CustomerData & { document: string }): Promise<Customer> {
    const customer = Customer.create(data);
    if (await this.customers.findByDocument(customer.document.value)) {
      throw new ConflictError(
        `A customer with document ${customer.document.formatted} already exists`,
      );
    }
    await this.customers.save(customer);
    return customer;
  }

  list(): Promise<Customer[]> {
    return this.customers.list();
  }

  async get(id: string): Promise<Customer> {
    const customer = await this.customers.findById(id);
    if (!customer) {
      throw new NotFoundError('Customer', id);
    }
    return customer;
  }

  /** Identifies a customer by CPF/CNPJ (masked or not). */
  async getByDocument(document: string): Promise<Customer> {
    const normalized = Document.create(document).value;
    const customer = await this.customers.findByDocument(normalized);
    if (!customer) {
      throw new NotFoundError('Customer', document);
    }
    return customer;
  }

  async update(id: string, data: CustomerData): Promise<Customer> {
    const customer = await this.get(id);
    customer.update(data);
    await this.customers.save(customer);
    return customer;
  }

  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.customers.delete(id);
  }
}
