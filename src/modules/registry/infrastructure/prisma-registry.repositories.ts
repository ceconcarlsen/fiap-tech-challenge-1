import { Injectable } from '@nestjs/common';
import { Customer as CustomerRow, Vehicle as VehicleRow } from '@prisma/client';
import { Document } from '../../../shared/domain/value-objects/document';
import { LicensePlate } from '../../../shared/domain/value-objects/license-plate';
import { withConstraintTranslation } from '../../../shared/infrastructure/database/prisma-errors';
import { PrismaService } from '../../../shared/infrastructure/database/prisma.service';
import { Customer } from '../domain/customer';
import { CustomerRepository, VehicleRepository } from '../domain/repositories';
import { Vehicle } from '../domain/vehicle';

const toCustomer = (row: CustomerRow): Customer =>
  Customer.restore({
    id: row.id,
    name: row.name,
    document: Document.create(row.document),
    email: row.email,
    phone: row.phone,
  });

const toVehicle = (row: VehicleRow): Vehicle =>
  Vehicle.restore({
    id: row.id,
    licensePlate: LicensePlate.create(row.licensePlate),
    brand: row.brand,
    model: row.model,
    year: row.year,
    customerId: row.customerId,
  });

@Injectable()
export class PrismaCustomerRepository extends CustomerRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(customer: Customer): Promise<void> {
    const data = {
      name: customer.name,
      document: customer.document.value,
      documentType: customer.document.type,
      email: customer.email,
      phone: customer.phone,
    };
    await withConstraintTranslation(
      () =>
        this.prisma.client.customer.upsert({
          where: { id: customer.id },
          create: { id: customer.id, ...data },
          update: data,
        }),
      { unique: `A customer with document ${customer.document.formatted} already exists` },
    );
  }

  async findById(id: string): Promise<Customer | null> {
    const row = await this.prisma.client.customer.findUnique({ where: { id } });
    return row ? toCustomer(row) : null;
  }

  async findByDocument(document: string): Promise<Customer | null> {
    const row = await this.prisma.client.customer.findUnique({ where: { document } });
    return row ? toCustomer(row) : null;
  }

  async list(): Promise<Customer[]> {
    const rows = await this.prisma.client.customer.findMany({ orderBy: { name: 'asc' } });
    return rows.map(toCustomer);
  }

  async delete(id: string): Promise<void> {
    await withConstraintTranslation(() => this.prisma.client.customer.delete({ where: { id } }), {
      foreignKey: 'Customer cannot be deleted: it has vehicles or service orders',
    });
  }
}

@Injectable()
export class PrismaVehicleRepository extends VehicleRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(vehicle: Vehicle): Promise<void> {
    const data = {
      licensePlate: vehicle.licensePlate.value,
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      customerId: vehicle.customerId,
    };
    await withConstraintTranslation(
      () =>
        this.prisma.client.vehicle.upsert({
          where: { id: vehicle.id },
          create: { id: vehicle.id, ...data },
          update: data,
        }),
      { unique: `A vehicle with license plate ${vehicle.licensePlate.value} already exists` },
    );
  }

  async findById(id: string): Promise<Vehicle | null> {
    const row = await this.prisma.client.vehicle.findUnique({ where: { id } });
    return row ? toVehicle(row) : null;
  }

  async findByLicensePlate(licensePlate: string): Promise<Vehicle | null> {
    const row = await this.prisma.client.vehicle.findUnique({ where: { licensePlate } });
    return row ? toVehicle(row) : null;
  }

  async list(filter?: { customerId?: string }): Promise<Vehicle[]> {
    const rows = await this.prisma.client.vehicle.findMany({
      where: filter?.customerId ? { customerId: filter.customerId } : undefined,
      orderBy: { licensePlate: 'asc' },
    });
    return rows.map(toVehicle);
  }

  async delete(id: string): Promise<void> {
    await withConstraintTranslation(() => this.prisma.client.vehicle.delete({ where: { id } }), {
      foreignKey: 'Vehicle cannot be deleted: it is referenced by service orders',
    });
  }
}
