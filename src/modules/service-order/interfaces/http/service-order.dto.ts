import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { NewVehicleRequest } from '../../../registry/interfaces/http/registry.dto';
import { ServiceOrderDetails } from '../../application/service-order.queries';
import { BudgetDecision } from '../../domain/order-items';
import { ServiceOrder } from '../../domain/service-order';
import { ServiceOrderStatus } from '../../domain/service-order-status';

// ---------- Requests ----------

export class RequestedServiceDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiPropertyOptional({ default: 1, example: 1 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  quantity?: number;
}

export class RequestedPartDto {
  @ApiProperty()
  @IsUUID()
  partId: string;

  @ApiProperty({ example: 4 })
  @IsInt()
  @IsPositive()
  quantity: number;
}

export class AddItemsRequest {
  @ApiPropertyOptional({ type: [RequestedServiceDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RequestedServiceDto)
  services?: RequestedServiceDto[];

  @ApiPropertyOptional({ type: [RequestedPartDto], description: 'Parts and supplies' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RequestedPartDto)
  parts?: RequestedPartDto[];
}

export class OpenServiceOrderRequest extends AddItemsRequest {
  @ApiProperty({ description: 'CPF or CNPJ of a registered customer', example: '529.982.247-25' })
  @IsString()
  @IsNotEmpty()
  customerDocument: string;

  @ApiProperty({
    type: NewVehicleRequest,
    description: 'Reused when the plate is already registered for this customer',
  })
  @ValidateNested()
  @Type(() => NewVehicleRequest)
  vehicle: NewVehicleRequest;

  @ApiPropertyOptional({ example: 'Cliente relata barulho ao frear' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ListServiceOrdersQuery {
  @ApiPropertyOptional({ enum: ServiceOrderStatus })
  @IsOptional()
  @IsEnum(ServiceOrderStatus)
  status?: ServiceOrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;
}

export class CustomerDocumentRequest {
  @ApiProperty({ description: 'CPF or CNPJ of the order owner', example: '529.982.247-25' })
  @IsString()
  @IsNotEmpty()
  document: string;
}

export class CustomerDocumentQuery extends CustomerDocumentRequest {}

// ---------- Responses ----------

export class OrderItemResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ example: 120 }) unitPrice: number;
  @ApiProperty({ example: 120 }) total: number;
}

export class BudgetResponse {
  @ApiProperty({ example: 302 }) total: number;
  @ApiProperty() issuedAt: Date;
  @ApiProperty({ enum: BudgetDecision, nullable: true }) decision: BudgetDecision | null;
  @ApiProperty({ nullable: true }) decidedAt: Date | null;
}

export class StatusChangeResponse {
  @ApiProperty({ enum: ServiceOrderStatus }) status: ServiceOrderStatus;
  @ApiProperty() changedAt: Date;
}

export class ServiceOrderResponse {
  @ApiProperty() id: string;
  @ApiProperty({ example: 1 }) number: number;
  @ApiProperty({ enum: ServiceOrderStatus }) status: ServiceOrderStatus;
  @ApiProperty() customerId: string;
  @ApiProperty() vehicleId: string;
  @ApiProperty({ nullable: true }) notes: string | null;
  @ApiProperty({ type: [OrderItemResponse] }) services: OrderItemResponse[];
  @ApiProperty({ type: [OrderItemResponse], description: 'Parts and supplies' })
  parts: OrderItemResponse[];
  @ApiProperty({ description: 'Total of the current items', example: 302 })
  estimatedTotal: number;
  @ApiProperty({ type: BudgetResponse, nullable: true }) budget: BudgetResponse | null;
  @ApiProperty({ type: [StatusChangeResponse] }) history: StatusChangeResponse[];
  @ApiProperty({ nullable: true, description: 'Minutes between start and end of execution' })
  executionMinutes: number | null;
  @ApiProperty() createdAt: Date;

  static from(order: ServiceOrder): ServiceOrderResponse {
    return {
      id: order.id,
      number: order.number as number,
      status: order.status,
      customerId: order.customerId,
      vehicleId: order.vehicleId,
      notes: order.notes,
      services: order.services.map((s) => ({
        id: s.serviceId,
        name: s.name,
        quantity: s.quantity,
        unitPrice: s.unitPrice.reais,
        total: s.total.reais,
      })),
      parts: order.parts.map((p) => ({
        id: p.partId,
        name: p.name,
        quantity: p.quantity,
        unitPrice: p.unitPrice.reais,
        total: p.total.reais,
      })),
      estimatedTotal: order.estimatedTotal.reais,
      budget: order.budget
        ? {
            total: order.budget.total.reais,
            issuedAt: order.budget.issuedAt,
            decision: order.budget.decision,
            decidedAt: order.budget.decidedAt,
          }
        : null,
      history: order.history.map((h) => ({ status: h.status, changedAt: h.changedAt })),
      executionMinutes: order.executionMinutes,
      createdAt: order.createdAt,
    };
  }
}

export class OrderCustomerResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() document: string;
}

export class OrderVehicleResponse {
  @ApiProperty() id: string;
  @ApiProperty() licensePlate: string;
  @ApiProperty() brand: string;
  @ApiProperty() model: string;
  @ApiProperty() year: number;
}

export class ServiceOrderDetailsResponse extends ServiceOrderResponse {
  @ApiProperty({ type: OrderCustomerResponse }) customer: OrderCustomerResponse;
  @ApiProperty({ type: OrderVehicleResponse }) vehicle: OrderVehicleResponse;

  static fromDetails({
    order,
    customer,
    vehicle,
  }: ServiceOrderDetails): ServiceOrderDetailsResponse {
    return {
      ...ServiceOrderResponse.from(order),
      customer: { id: customer.id, name: customer.name, document: customer.document.value },
      vehicle: {
        id: vehicle.id,
        licensePlate: vehicle.licensePlate.value,
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year,
      },
    };
  }
}

export class ServiceExecutionTimeResponse {
  @ApiProperty() serviceId: string;
  @ApiProperty() name: string;
  @ApiProperty() executedOrders: number;
  @ApiProperty() averageExecutionMinutes: number;
}

export class ExecutionTimeReportResponse {
  @ApiProperty({ description: 'Completed orders that went through execution' })
  executedOrders: number;
  @ApiProperty({ nullable: true }) averageExecutionMinutes: number | null;
  @ApiProperty({ type: [ServiceExecutionTimeResponse] })
  byService: ServiceExecutionTimeResponse[];
}
