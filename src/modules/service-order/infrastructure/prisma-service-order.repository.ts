import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ConflictError } from '../../../shared/domain/errors';
import { Money } from '../../../shared/domain/value-objects/money';
import { PrismaService } from '../../../shared/infrastructure/database/prisma.service';
import { Budget, BudgetDecision, PartItem, ServiceItem } from '../domain/order-items';
import { ServiceOrder } from '../domain/service-order';
import { ServiceOrderStatus } from '../domain/service-order-status';
import { ServiceOrderRepository } from '../domain/service-order.repository';

const include = {
  services: { orderBy: { name: 'asc' } },
  parts: { orderBy: { name: 'asc' } },
  statusHistory: { orderBy: { changedAt: 'asc' } },
} satisfies Prisma.ServiceOrderInclude;

type ServiceOrderRow = Prisma.ServiceOrderGetPayload<{ include: typeof include }>;

const toDomain = (row: ServiceOrderRow): ServiceOrder =>
  ServiceOrder.restore({
    id: row.id,
    number: row.number,
    customerId: row.customerId,
    vehicleId: row.vehicleId,
    status: row.status as ServiceOrderStatus,
    notes: row.notes,
    services: row.services.map(
      (s) => new ServiceItem(s.serviceId, s.name, Money.fromCents(s.unitPriceCents), s.quantity),
    ),
    parts: row.parts.map(
      (p) => new PartItem(p.partId, p.name, Money.fromCents(p.unitPriceCents), p.quantity),
    ),
    budget:
      row.budgetTotalCents !== null && row.budgetIssuedAt
        ? new Budget(
            Money.fromCents(row.budgetTotalCents),
            row.budgetIssuedAt,
            (row.budgetDecision as BudgetDecision | null) ?? null,
            row.budgetDecidedAt,
          )
        : null,
    history: row.statusHistory.map((h) => ({
      status: h.status as ServiceOrderStatus,
      changedAt: h.changedAt,
    })),
    createdAt: row.createdAt,
    version: row.version,
  });

/**
 * Persists the whole aggregate. Child collections (items and history) are replaced on every
 * save; this runs inside the use case transaction, so readers never see a partial state.
 */
@Injectable()
export class PrismaServiceOrderRepository extends ServiceOrderRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async save(order: ServiceOrder): Promise<void> {
    const db = this.prisma.client;
    const data = {
      status: order.status,
      notes: order.notes,
      budgetTotalCents: order.budget?.total.cents ?? null,
      budgetIssuedAt: order.budget?.issuedAt ?? null,
      budgetDecision: order.budget?.decision ?? null,
      budgetDecidedAt: order.budget?.decidedAt ?? null,
    };

    let number: number;
    let version = order.version;
    if (order.number === null) {
      const created = await db.serviceOrder.create({
        data: {
          id: order.id,
          customerId: order.customerId,
          vehicleId: order.vehicleId,
          createdAt: order.createdAt,
          version,
          ...data,
        },
      });
      number = created.number;
    } else {
      const { count } = await db.serviceOrder.updateMany({
        where: { id: order.id, version: order.version },
        data: { ...data, version: { increment: 1 } },
      });
      if (count === 0) {
        throw new ConflictError(
          `Service order ${order.number} was modified by another operation. Please retry.`,
        );
      }
      number = order.number;
      version += 1;
    }

    await db.serviceOrderServiceItem.deleteMany({ where: { serviceOrderId: order.id } });
    await db.serviceOrderPartItem.deleteMany({ where: { serviceOrderId: order.id } });
    await db.serviceOrderStatusHistory.deleteMany({ where: { serviceOrderId: order.id } });
    await db.serviceOrderServiceItem.createMany({
      data: order.services.map((s) => ({
        serviceOrderId: order.id,
        serviceId: s.serviceId,
        name: s.name,
        unitPriceCents: s.unitPrice.cents,
        quantity: s.quantity,
      })),
    });
    await db.serviceOrderPartItem.createMany({
      data: order.parts.map((p) => ({
        serviceOrderId: order.id,
        partId: p.partId,
        name: p.name,
        unitPriceCents: p.unitPrice.cents,
        quantity: p.quantity,
      })),
    });
    await db.serviceOrderStatusHistory.createMany({
      data: order.history.map((h) => ({
        serviceOrderId: order.id,
        status: h.status,
        changedAt: h.changedAt,
      })),
    });

    order.markPersisted(version, number);
  }

  async findById(id: string): Promise<ServiceOrder | null> {
    const row = await this.prisma.client.serviceOrder.findUnique({ where: { id }, include });
    return row ? toDomain(row) : null;
  }

  async list(filter?: {
    status?: ServiceOrderStatus;
    customerId?: string;
  }): Promise<ServiceOrder[]> {
    const rows = await this.prisma.client.serviceOrder.findMany({
      where: { status: filter?.status, customerId: filter?.customerId },
      include,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toDomain);
  }

  async listExecuted(): Promise<ServiceOrder[]> {
    const rows = await this.prisma.client.serviceOrder.findMany({
      where: {
        status: { in: [ServiceOrderStatus.COMPLETED, ServiceOrderStatus.DELIVERED] },
        statusHistory: { some: { status: ServiceOrderStatus.IN_PROGRESS } },
      },
      include,
    });
    return rows.map(toDomain);
  }
}
