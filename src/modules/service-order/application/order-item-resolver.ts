import { Injectable } from '@nestjs/common';
import { BusinessRuleError } from '../../../shared/domain/errors';
import { PartService } from '../../catalog/application/part.service';
import { RepairServiceCatalog } from '../../catalog/application/repair-service.service';
import { PartItem, ServiceItem } from '../domain/order-items';
import { ServiceOrder } from '../domain/service-order';

export interface RequestedService {
  serviceId: string;
  quantity?: number;
}

export interface RequestedPart {
  partId: string;
  quantity: number;
}

export interface RequestedItems {
  services?: RequestedService[];
  parts?: RequestedPart[];
}

/**
 * Translates catalog entries into service order line items (anti-corruption between the
 * catalog context and the service order context): copies name and current price, refuses
 * inactive services and parts without enough stock at quotation time.
 */
@Injectable()
export class OrderItemResolver {
  constructor(
    private readonly services: RepairServiceCatalog,
    private readonly parts: PartService,
  ) {}

  async addTo(order: ServiceOrder, items: RequestedItems): Promise<void> {
    for (const requested of items.services ?? []) {
      const service = await this.services.getActive(requested.serviceId);
      order.addService(
        new ServiceItem(service.id, service.name, service.price, requested.quantity ?? 1),
      );
    }
    for (const requested of items.parts ?? []) {
      const part = await this.parts.get(requested.partId);
      const alreadyInOrder = order.parts.find((p) => p.partId === part.id)?.quantity ?? 0;
      if (!part.hasAvailable(alreadyInOrder + requested.quantity)) {
        throw new BusinessRuleError(
          `Insufficient stock for ${part.sku} (${part.name}): available ${part.stockQuantity}`,
        );
      }
      order.addPart(new PartItem(part.id, part.name, part.price, requested.quantity));
    }
  }
}
