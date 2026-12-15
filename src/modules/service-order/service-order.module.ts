import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { RegistryModule } from '../registry/registry.module';
import { OpenServiceOrderUseCase } from './application/open-service-order.use-case';
import { OrderItemResolver } from './application/order-item-resolver';
import { ServiceOrderUnitOfWork } from './application/service-order-unit-of-work';
import { ServiceOrderQueries } from './application/service-order.queries';
import {
  AddItemsUseCase,
  CompleteServiceOrderUseCase,
  DecideBudgetUseCase,
  DeliverVehicleUseCase,
  IssueBudgetUseCase,
  StartDiagnosisUseCase,
} from './application/workflow.use-cases';
import { ServiceOrderRepository } from './domain/service-order.repository';
import { PrismaServiceOrderRepository } from './infrastructure/prisma-service-order.repository';
import { AdminServiceOrdersController } from './interfaces/http/admin-service-orders.controller';
import { PublicServiceOrdersController } from './interfaces/http/public-service-orders.controller';

/**
 * Service order bounded context (core domain). Consumes the published application
 * services of the Registry and Catalog contexts (customer/supplier relationship).
 */
@Module({
  imports: [RegistryModule, CatalogModule],
  controllers: [AdminServiceOrdersController, PublicServiceOrdersController],
  providers: [
    ServiceOrderUnitOfWork,
    OrderItemResolver,
    OpenServiceOrderUseCase,
    AddItemsUseCase,
    StartDiagnosisUseCase,
    IssueBudgetUseCase,
    DecideBudgetUseCase,
    CompleteServiceOrderUseCase,
    DeliverVehicleUseCase,
    ServiceOrderQueries,
    { provide: ServiceOrderRepository, useClass: PrismaServiceOrderRepository },
  ],
})
export class ServiceOrderModule {}
