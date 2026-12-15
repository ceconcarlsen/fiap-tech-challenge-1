import { Injectable } from '@nestjs/common';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { LicensePlate } from '../../../shared/domain/value-objects/license-plate';
import { CustomerRepository, VehicleRepository } from '../domain/repositories';
import { Vehicle, VehicleData } from '../domain/vehicle';

export type NewVehicleData = VehicleData & { licensePlate: string; customerId: string };

@Injectable()
export class VehicleService {
  constructor(
    private readonly vehicles: VehicleRepository,
    private readonly customers: CustomerRepository,
  ) {}

  async create(data: NewVehicleData): Promise<Vehicle> {
    if (!(await this.customers.findById(data.customerId))) {
      throw new NotFoundError('Customer', data.customerId);
    }
    const vehicle = Vehicle.create(data);
    if (await this.vehicles.findByLicensePlate(vehicle.licensePlate.value)) {
      throw new ConflictError(
        `A vehicle with license plate ${vehicle.licensePlate.value} already exists`,
      );
    }
    await this.vehicles.save(vehicle);
    return vehicle;
  }

  /**
   * Used when opening a service order: reuses the vehicle when the plate is already
   * registered for this customer, or registers it otherwise.
   */
  async findOrRegister(data: NewVehicleData): Promise<Vehicle> {
    const plate = LicensePlate.create(data.licensePlate).value;
    const existing = await this.vehicles.findByLicensePlate(plate);
    if (!existing) {
      return this.create(data);
    }
    if (!existing.belongsTo(data.customerId)) {
      throw new BusinessRuleError(`Vehicle ${plate} is registered to another customer`);
    }
    return existing;
  }

  list(filter?: { customerId?: string }): Promise<Vehicle[]> {
    return this.vehicles.list(filter);
  }

  async get(id: string): Promise<Vehicle> {
    const vehicle = await this.vehicles.findById(id);
    if (!vehicle) {
      throw new NotFoundError('Vehicle', id);
    }
    return vehicle;
  }

  async update(id: string, data: VehicleData): Promise<Vehicle> {
    const vehicle = await this.get(id);
    vehicle.update(data);
    await this.vehicles.save(vehicle);
    return vehicle;
  }

  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.vehicles.delete(id);
  }
}
