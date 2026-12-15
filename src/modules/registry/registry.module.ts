import { Module } from '@nestjs/common';
import { CustomerService } from './application/customer.service';
import { VehicleService } from './application/vehicle.service';
import { CustomerRepository, VehicleRepository } from './domain/repositories';
import {
  PrismaCustomerRepository,
  PrismaVehicleRepository,
} from './infrastructure/prisma-registry.repositories';
import { CustomersController } from './interfaces/http/customers.controller';
import { VehiclesController } from './interfaces/http/vehicles.controller';

/** Registry bounded context: customers and their vehicles. */
@Module({
  controllers: [CustomersController, VehiclesController],
  providers: [
    CustomerService,
    VehicleService,
    { provide: CustomerRepository, useClass: PrismaCustomerRepository },
    { provide: VehicleRepository, useClass: PrismaVehicleRepository },
  ],
  // Application services are the published interface consumed by the service order context.
  exports: [CustomerService, VehicleService],
})
export class RegistryModule {}
