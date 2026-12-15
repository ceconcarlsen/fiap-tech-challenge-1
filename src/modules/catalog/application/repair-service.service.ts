import { Injectable } from '@nestjs/common';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { RepairService, RepairServiceData } from '../domain/repair-service';
import { RepairServiceRepository } from '../domain/repositories';

@Injectable()
export class RepairServiceCatalog {
  constructor(private readonly services: RepairServiceRepository) {}

  async create(data: RepairServiceData): Promise<RepairService> {
    const service = RepairService.create(data);
    if (await this.services.findByName(service.name)) {
      throw new ConflictError(`A service named "${service.name}" already exists`);
    }
    await this.services.save(service);
    return service;
  }

  list(filter?: { onlyActive?: boolean }): Promise<RepairService[]> {
    return this.services.list(filter);
  }

  async get(id: string): Promise<RepairService> {
    const service = await this.services.findById(id);
    if (!service) {
      throw new NotFoundError('Service', id);
    }
    return service;
  }

  /** Used when quoting a service order: inactive services cannot be offered. */
  async getActive(id: string): Promise<RepairService> {
    const service = await this.get(id);
    if (!service.active) {
      throw new BusinessRuleError(`Service "${service.name}" is inactive`);
    }
    return service;
  }

  async update(id: string, data: RepairServiceData): Promise<RepairService> {
    const service = await this.get(id);
    service.update(data);
    await this.services.save(service);
    return service;
  }

  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.services.delete(id);
  }
}
