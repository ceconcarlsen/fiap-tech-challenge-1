import { Injectable } from '@nestjs/common';
import { CustomerService } from '../../registry/application/customer.service';
import { VehicleService } from '../../registry/application/vehicle.service';
import { ServiceOrder } from '../domain/service-order';
import { OrderItemResolver, RequestedItems } from './order-item-resolver';
import { ServiceOrderUnitOfWork } from './service-order-unit-of-work';

export interface OpenServiceOrderInput extends RequestedItems {
  /** CPF or CNPJ of an already registered customer. */
  customerDocument: string;
  vehicle: { licensePlate: string; brand: string; model: string; year: number };
  notes?: string;
}

/**
 * Opens a service order: identifies the customer by CPF/CNPJ, reuses or registers the
 * vehicle and adds the requested services, parts and supplies. All in one transaction.
 */
@Injectable()
export class OpenServiceOrderUseCase {
  constructor(
    private readonly customers: CustomerService,
    private readonly vehicles: VehicleService,
    private readonly items: OrderItemResolver,
    private readonly unitOfWork: ServiceOrderUnitOfWork,
  ) {}

  execute(input: OpenServiceOrderInput): Promise<ServiceOrder> {
    return this.unitOfWork.create(async () => {
      const customer = await this.customers.getByDocument(input.customerDocument);
      const vehicle = await this.vehicles.findOrRegister({
        ...input.vehicle,
        customerId: customer.id,
      });
      const order = ServiceOrder.open({
        customerId: customer.id,
        vehicleId: vehicle.id,
        notes: input.notes,
      });
      await this.items.addTo(order, input);
      return order;
    });
  }
}
