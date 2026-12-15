import { Injectable } from '@nestjs/common';
import { CustomerService } from '../../registry/application/customer.service';
import { VehicleService } from '../../registry/application/vehicle.service';
import { Customer } from '../../registry/domain/customer';
import { Vehicle } from '../../registry/domain/vehicle';
import { ServiceOrder } from '../domain/service-order';
import { ServiceOrderStatus } from '../domain/service-order-status';
import { ServiceOrderRepository } from '../domain/service-order.repository';
import { ServiceOrderUnitOfWork } from './service-order-unit-of-work';
import { assertOwnership } from './workflow.use-cases';

export interface ServiceOrderDetails {
  order: ServiceOrder;
  customer: Customer;
  vehicle: Vehicle;
}

export interface ExecutionTimeReport {
  executedOrders: number;
  averageExecutionMinutes: number | null;
  byService: Array<{
    serviceId: string;
    name: string;
    executedOrders: number;
    averageExecutionMinutes: number;
  }>;
}

const average = (values: number[]): number =>
  Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);

@Injectable()
export class ServiceOrderQueries {
  constructor(
    private readonly orders: ServiceOrderRepository,
    private readonly unitOfWork: ServiceOrderUnitOfWork,
    private readonly customers: CustomerService,
    private readonly vehicles: VehicleService,
  ) {}

  list(filter?: { status?: ServiceOrderStatus; customerId?: string }): Promise<ServiceOrder[]> {
    return this.orders.list(filter);
  }

  async details(id: string): Promise<ServiceOrderDetails> {
    const order = await this.unitOfWork.load(id);
    const [customer, vehicle] = await Promise.all([
      this.customers.get(order.customerId),
      this.vehicles.get(order.vehicleId),
    ]);
    return { order, customer, vehicle };
  }

  /** Public tracking: the customer proves ownership with their CPF/CNPJ. */
  async track(id: string, customerDocument: string): Promise<ServiceOrderDetails> {
    const order = await this.unitOfWork.load(id);
    await assertOwnership(this.customers, order, customerDocument);
    return this.details(id);
  }

  /** Average time between start of execution and completion, overall and per service. */
  async executionTimeReport(): Promise<ExecutionTimeReport> {
    const executed = (await this.orders.listExecuted()).filter((o) => o.executionMinutes !== null);
    const perService = new Map<string, { name: string; minutes: number[] }>();
    for (const order of executed) {
      for (const service of order.services) {
        const entry = perService.get(service.serviceId) ?? { name: service.name, minutes: [] };
        entry.minutes.push(order.executionMinutes as number);
        perService.set(service.serviceId, entry);
      }
    }
    return {
      executedOrders: executed.length,
      averageExecutionMinutes: executed.length
        ? average(executed.map((o) => o.executionMinutes as number))
        : null,
      byService: [...perService.entries()]
        .map(([serviceId, { name, minutes }]) => ({
          serviceId,
          name,
          executedOrders: minutes.length,
          averageExecutionMinutes: average(minutes),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}
