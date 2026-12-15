import { Module } from '@nestjs/common';
import { PartService } from './application/part.service';
import { RepairServiceCatalog } from './application/repair-service.service';
import { PartRepository, RepairServiceRepository } from './domain/repositories';
import {
  PrismaPartRepository,
  PrismaRepairServiceRepository,
} from './infrastructure/prisma-catalog.repositories';
import { PartsController } from './interfaces/http/parts.controller';
import { RepairServicesController } from './interfaces/http/repair-services.controller';

/** Catalog and stock bounded context: services offered, parts and supplies. */
@Module({
  controllers: [RepairServicesController, PartsController],
  providers: [
    RepairServiceCatalog,
    PartService,
    { provide: RepairServiceRepository, useClass: PrismaRepairServiceRepository },
    { provide: PartRepository, useClass: PrismaPartRepository },
  ],
  exports: [RepairServiceCatalog, PartService],
})
export class CatalogModule {}
