import {
  Body,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { Money } from '../../../../shared/domain/value-objects/money';
import { AdminController } from '../../../identity/interfaces/http/admin-controller.decorator';
import { PartService } from '../../application/part.service';
import {
  CreatePartRequest,
  ListPartsQuery,
  PartResponse,
  StockEntryRequest,
  UpdatePartRequest,
} from './catalog.dto';

@AdminController('parts', 'Parts and supplies')
export class PartsController {
  constructor(private readonly parts: PartService) {}

  @Post()
  @ApiCreatedResponse({ type: PartResponse })
  @ApiConflictResponse({ description: 'SKU already registered' })
  async create(@Body() body: CreatePartRequest): Promise<PartResponse> {
    return PartResponse.from(
      await this.parts.create({ ...body, price: Money.fromReais(body.price) }),
    );
  }

  @Get()
  @ApiOkResponse({ type: [PartResponse] })
  async list(@Query() query: ListPartsQuery): Promise<PartResponse[]> {
    return (await this.parts.list(query)).map(PartResponse.from);
  }

  @Get(':id')
  @ApiOkResponse({ type: PartResponse })
  @ApiNotFoundResponse()
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<PartResponse> {
    return PartResponse.from(await this.parts.get(id));
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update part data (stock is changed only by entries and service orders)',
  })
  @ApiOkResponse({ type: PartResponse })
  @ApiNotFoundResponse()
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePartRequest,
  ): Promise<PartResponse> {
    return PartResponse.from(
      await this.parts.update(id, { ...body, price: Money.fromReais(body.price) }),
    );
  }

  @Post(':id/stock-entries')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register a stock entry (goods received)' })
  @ApiOkResponse({ type: PartResponse })
  async restock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: StockEntryRequest,
  ): Promise<PartResponse> {
    return PartResponse.from(await this.parts.restock(id, body.quantity));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.parts.delete(id);
  }
}
