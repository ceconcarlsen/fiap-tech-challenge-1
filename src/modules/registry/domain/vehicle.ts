import { randomUUID } from 'node:crypto';
import { ValidationError } from '../../../shared/domain/errors';
import { LicensePlate } from '../../../shared/domain/value-objects/license-plate';

export interface VehicleProps {
  id: string;
  licensePlate: LicensePlate;
  brand: string;
  model: string;
  year: number;
  customerId: string;
}

export interface VehicleData {
  brand: string;
  model: string;
  year: number;
}

const FIRST_CAR_YEAR = 1886;

/** Vehicle owned by a customer. Referenced by id from service orders. */
export class Vehicle {
  private constructor(private props: VehicleProps) {}

  static create(data: VehicleData & { licensePlate: string; customerId: string }): Vehicle {
    return new Vehicle({
      id: randomUUID(),
      licensePlate: LicensePlate.create(data.licensePlate),
      customerId: data.customerId,
      ...Vehicle.validate(data),
    });
  }

  static restore(props: VehicleProps): Vehicle {
    return new Vehicle(props);
  }

  update(data: VehicleData): void {
    this.props = { ...this.props, ...Vehicle.validate(data) };
  }

  belongsTo(customerId: string): boolean {
    return this.props.customerId === customerId;
  }

  private static validate(data: VehicleData): VehicleData {
    const brand = data.brand?.trim();
    const model = data.model?.trim();
    if (!brand || !model) {
      throw new ValidationError('Vehicle brand and model are required');
    }
    const maxYear = new Date().getFullYear() + 1; // next year's models are already sold
    if (!Number.isInteger(data.year) || data.year < FIRST_CAR_YEAR || data.year > maxYear) {
      throw new ValidationError(`Vehicle year must be between ${FIRST_CAR_YEAR} and ${maxYear}`);
    }
    return { brand, model, year: data.year };
  }

  get id(): string {
    return this.props.id;
  }
  get licensePlate(): LicensePlate {
    return this.props.licensePlate;
  }
  get brand(): string {
    return this.props.brand;
  }
  get model(): string {
    return this.props.model;
  }
  get year(): number {
    return this.props.year;
  }
  get customerId(): string {
    return this.props.customerId;
  }
}
