import { Customer } from './customer';
import { Vehicle } from './vehicle';

export abstract class CustomerRepository {
  abstract save(customer: Customer): Promise<void>;
  abstract findById(id: string): Promise<Customer | null>;
  abstract findByDocument(document: string): Promise<Customer | null>;
  abstract list(): Promise<Customer[]>;
  /** Throws ConflictError when the customer still has vehicles or service orders. */
  abstract delete(id: string): Promise<void>;
}

export abstract class VehicleRepository {
  abstract save(vehicle: Vehicle): Promise<void>;
  abstract findById(id: string): Promise<Vehicle | null>;
  abstract findByLicensePlate(licensePlate: string): Promise<Vehicle | null>;
  abstract list(filter?: { customerId?: string }): Promise<Vehicle[]>;
  /** Throws ConflictError when the vehicle is referenced by service orders. */
  abstract delete(id: string): Promise<void>;
}
