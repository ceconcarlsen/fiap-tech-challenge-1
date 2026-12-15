import { ConflictError } from '../../../shared/domain/errors';
import { Customer } from '../domain/customer';
import { CustomerRepository, VehicleRepository } from '../domain/repositories';
import { Vehicle } from '../domain/vehicle';

/** In-memory adapters used by unit tests (test doubles for the repository ports). */
export class InMemoryCustomerRepository extends CustomerRepository {
  readonly items = new Map<string, Customer>();
  /** Ids that cannot be deleted (simulates foreign keys). */
  readonly referenced = new Set<string>();

  async save(customer: Customer): Promise<void> {
    this.items.set(customer.id, customer);
  }
  async findById(id: string): Promise<Customer | null> {
    return this.items.get(id) ?? null;
  }
  async findByDocument(document: string): Promise<Customer | null> {
    return [...this.items.values()].find((c) => c.document.value === document) ?? null;
  }
  async list(): Promise<Customer[]> {
    return [...this.items.values()];
  }
  async delete(id: string): Promise<void> {
    if (this.referenced.has(id)) {
      throw new ConflictError('Customer has vehicles or service orders');
    }
    this.items.delete(id);
  }
}

export class InMemoryVehicleRepository extends VehicleRepository {
  readonly items = new Map<string, Vehicle>();

  async save(vehicle: Vehicle): Promise<void> {
    this.items.set(vehicle.id, vehicle);
  }
  async findById(id: string): Promise<Vehicle | null> {
    return this.items.get(id) ?? null;
  }
  async findByLicensePlate(licensePlate: string): Promise<Vehicle | null> {
    return [...this.items.values()].find((v) => v.licensePlate.value === licensePlate) ?? null;
  }
  async list(filter?: { customerId?: string }): Promise<Vehicle[]> {
    return [...this.items.values()].filter(
      (v) => !filter?.customerId || v.customerId === filter.customerId,
    );
  }
  async delete(id: string): Promise<void> {
    this.items.delete(id);
  }
}
