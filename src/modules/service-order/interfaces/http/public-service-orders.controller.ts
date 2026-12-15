import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ServiceOrderQueries } from '../../application/service-order.queries';
import { Decision, DecideBudgetUseCase } from '../../application/workflow.use-cases';
import {
  CustomerDocumentQuery,
  CustomerDocumentRequest,
  ServiceOrderDetailsResponse,
  ServiceOrderResponse,
} from './service-order.dto';

/**
 * Customer-facing API (no JWT). The customer identifies the order by its id and proves
 * ownership with their CPF/CNPJ. Any mismatch returns 404.
 */
@ApiTags('Service orders (customer)')
@ApiNotFoundResponse({ description: 'Order not found or not owned by this document' })
@Controller('public/service-orders')
export class PublicServiceOrdersController {
  constructor(
    private readonly queries: ServiceOrderQueries,
    private readonly decideBudget: DecideBudgetUseCase,
  ) {}

  @Get(':id')
  @ApiOperation({ summary: 'Track the progress of my service order' })
  @ApiOkResponse({ type: ServiceOrderDetailsResponse })
  async track(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CustomerDocumentQuery,
  ): Promise<ServiceOrderDetailsResponse> {
    return ServiceOrderDetailsResponse.fromDetails(await this.queries.track(id, query.document));
  }

  @Post(':id/budget/approval')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve the budget of my service order' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CustomerDocumentRequest,
  ): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(
      await this.decideBudget.execute(id, Decision.APPROVE, body.document),
    );
  }

  @Post(':id/budget/rejection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject the budget of my service order' })
  @ApiOkResponse({ type: ServiceOrderResponse })
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CustomerDocumentRequest,
  ): Promise<ServiceOrderResponse> {
    return ServiceOrderResponse.from(
      await this.decideBudget.execute(id, Decision.REJECT, body.document),
    );
  }
}
