import { Body, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { AdminController } from '../../../identity/interfaces/http/admin-controller.decorator';
import { OpenServiceOrderUseCase } from '../../application/open-service-order.use-case';
import { ServiceOrderQueries } from '../../application/service-order.queries';
import {
  AddItemsUseCase,
  CompleteServiceOrderUseCase,
  Decision,
  DecideBudgetUseCase,
  DeliverVehicleUseCase,
  IssueBudgetUseCase,
  StartDiagnosisUseCase,
} from '../../application/workflow.use-cases';
import {
  AddItemsRequest,
  ExecutionTimeReportResponse,
  ListServiceOrdersQuery,
  OpenServiceOrderRequest,
  ServiceOrderDetailsResponse,
  ServiceOrderResponse,
} from './service-order.dto';

@AdminController('service-orders', 'Service orders (admin)')
@ApiUnprocessableEntityResponse({
  description: 'Business rule violated (e.g. invalid status change)',
})
export class AdminServiceOrdersController {
  constructor(
    private readonly openOrder: OpenServiceOrderUseCase,
    private readonly addItems: AddItemsUseCase,
    private readonly startDiagnosis: StartDiagnosisUseCase,
    private readonly issueBudget: IssueBudgetUseCase,
    private readonly decideBudget: DecideBudgetUseCase,
    private readonly completeOrder: CompleteServiceOrderUseCase,
    private readonly deliverVehicle: DeliverVehicleUseCase,
    private readonly queries: ServiceOrderQueries,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Open a service order (status RECEIVED)' })
  @ApiCreatedResponse({ type: ServiceOrderResponse })
  async open(@Body() body: OpenServiceOrderRequest): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.openOrder.execute(body));
  }

  @Get()
  @ApiOperation({ summary: 'List service orders' })
  @ApiOkResponse({ type: [ServiceOrderResponse] })
  async list(@Query() query: ListServiceOrdersQuery): Promise<ServiceOrderResponse[]> {
    return (await this.queries.list(query)).map(ServiceOrderResponse.from);
  }

  @Get('metrics/execution-time')
  @ApiOperation({ summary: 'Average execution time, overall and per service' })
  @ApiOkResponse({ type: ExecutionTimeReportResponse })
  executionTime(): Promise<ExecutionTimeReportResponse> {
    return this.queries.executionTimeReport();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Service order details, with customer and vehicle' })
  @ApiOkResponse({ type: ServiceOrderDetailsResponse })
  @ApiNotFoundResponse()
  async details(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderDetailsResponse> {
    return ServiceOrderDetailsResponse.fromDetails(await this.queries.details(id));
  }

  @Post(':id/diagnosis')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start the diagnosis (RECEIVED -> IN_DIAGNOSIS)' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async diagnose(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.startDiagnosis.execute(id));
  }

  @Post(':id/items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add services, parts and supplies (before the budget is issued)' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async items(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AddItemsRequest,
  ): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.addItems.execute(id, body));
  }

  @Post(':id/budget')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Generate the budget and send it for approval (IN_DIAGNOSIS -> AWAITING_APPROVAL)',
  })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async budget(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.issueBudget.execute(id));
  }

  @Post(':id/budget/approval')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Register budget approval given in person/by phone (-> IN_PROGRESS, withdraws stock)',
  })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async approve(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.decideBudget.execute(id, Decision.APPROVE));
  }

  @Post(':id/budget/rejection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register budget rejection (-> COMPLETED without execution)' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async reject(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.decideBudget.execute(id, Decision.REJECT));
  }

  @Post(':id/completion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finish the execution (IN_PROGRESS -> COMPLETED)' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async complete(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.completeOrder.execute(id));
  }

  @Post(':id/delivery')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deliver the vehicle to the customer (COMPLETED -> DELIVERED)' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async deliver(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(await this.deliverVehicle.execute(id));
  }
}
