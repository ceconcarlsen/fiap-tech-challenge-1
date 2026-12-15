import { Injectable } from '@nestjs/common';
import { Part as PartRow, Prisma, RepairService as RepairServiceRow } from '@prisma/client';
import { ConflictError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { withConstraintTranslation } from '../../../shared/infrastructure/database/prisma-errors';
import { PrismaService } from '../../../shared/infrastructure/database/prisma.service';
import { Part, PartType } from '../domain/part';
import { RepairService } from '../domain/repair-service';
import { PartRepository, RepairServiceRepository } from '../domain/repositories';

const toRepairService = (row: RepairServiceRow): RepairService =>
  RepairService.restore({
    id: row.id,
    name: row.name,
    description: row.description,
    price: Money.fromCents(row.priceCents),
    estimatedMinutes: row.estimatedMinutes,
    active: row.active,
  });

const toPart = (row: PartRow): Part =>
  Part.restore({
    id: row.id,
    sku: row.sku,
    name: row.name,
    type: row.type as PartType,
    price: Money.fromCents(row.priceCents),
    stockQuantity: row.stockQuantity,
    minimumStock: row.minimumStock,
    version: row.version,
  });

@Injectable()
export class PrismaRepairServiceRepository extends RepairServiceRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(service: RepairService): Promise<void> {
    const data = {
      name: service.name,
      description: service.description,
      priceCents: service.price.cents,
      estimatedMinutes: service.estimatedMinutes,
      active: service.active,
    };
    await withConstraintTranslation(
      () =>
        this.prisma.client.repairService.upsert({
          where: { id: service.id },
          create: { id: service.id, ...data },
          update: data,
        }),
      { unique: `A service named "${service.name}" already exists` },
    );
  }

  async findById(id: string): Promise<RepairService | null> {
    const row = await this.prisma.client.repairService.findUnique({ where: { id } });
    return row ? toRepairService(row) : null;
  }

  async findByName(name: string): Promise<RepairService | null> {
    const row = await this.prisma.client.repairService.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    return row ? toRepairService(row) : null;
  }

  async list(filter?: { onlyActive?: boolean }): Promise<RepairService[]> {
    const rows = await this.prisma.client.repairService.findMany({
      where: filter?.onlyActive ? { active: true } : undefined,
      orderBy: { name: 'asc' },
    });
    return rows.map(toRepairService);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.client.repairService.delete({ where: { id } });
  }
}

@Injectable()
export class PrismaPartRepository extends PartRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(part: Part): Promise<void> {
    const data = {
      name: part.name,
      type: part.type,
      priceCents: part.price.cents,
      stockQuantity: part.stockQuantity,
      minimumStock: part.minimumStock,
    };

    // Optimistic locking: only updates if nobody changed the row since it was read.
    const { count } = await this.prisma.client.part.updateMany({
      where: { id: part.id, version: part.version },
      data: { ...data, version: { increment: 1 } },
    });
    if (count === 1) {
      part.markPersisted(part.version + 1);
      return;
    }

    const exists = await this.prisma.client.part.count({ where: { id: part.id } });
    if (exists) {
      throw new ConflictError(`Part ${part.sku} was modified by another operation. Please retry.`);
    }
    await withConstraintTranslation(
      () =>
        this.prisma.client.part.create({
          data: { id: part.id, sku: part.sku, version: part.version, ...data },
        }),
      { unique: `A part with SKU ${part.sku} already exists` },
    );
  }

  async findById(id: string): Promise<Part | null> {
    const row = await this.prisma.client.part.findUnique({ where: { id } });
    return row ? toPart(row) : null;
  }

  async findBySku(sku: string): Promise<Part | null> {
    const row = await this.prisma.client.part.findUnique({ where: { sku } });
    return row ? toPart(row) : null;
  }

  async list(filter?: { belowMinimum?: boolean }): Promise<Part[]> {
    const where: Prisma.PartWhereInput | undefined = filter?.belowMinimum
      ? { stockQuantity: { lte: this.prisma.root.part.fields.minimumStock } }
      : undefined;
    const rows = await this.prisma.client.part.findMany({ where, orderBy: { name: 'asc' } });
    return rows.map(toPart);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.client.part.delete({ where: { id } });
  }
}
