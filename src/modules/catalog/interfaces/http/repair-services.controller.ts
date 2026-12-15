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
} from '@nestjs/swagger';
import { AdminController } from '../../../identity/interfaces/http/admin-controller.decorator';
import { RepairServiceCatalog } from '../../application/repair-service.service';
import {
  ListRepairServicesQuery,
  RepairServiceRequest,
  RepairServiceResponse,
  toRepairServiceData,
} from './catalog.dto';

@AdminController('services', 'Services')
export class RepairServicesController {
  constructor(private readonly catalog: RepairServiceCatalog) {}

  @Post()
  @ApiCreatedResponse({ type: RepairServiceResponse })
  @ApiConflictResponse({ description: 'Service name already registered' })
  async create(@Body() body: RepairServiceRequest): Promise<RepairServiceResponse> {
    return RepairServiceResponse.from(await this.catalog.create(toRepairServiceData(body)));
  }

  @Get()
  @ApiOkResponse({ type: [RepairServiceResponse] })
  async list(@Query() query: ListRepairServicesQuery): Promise<RepairServiceResponse[]> {
    return (await this.catalog.list(query)).map(RepairServiceResponse.from);
  }

  @Get(':id')
  @ApiOkResponse({ type: RepairServiceResponse })
  @ApiNotFoundResponse()
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<RepairServiceResponse> {
    return RepairServiceResponse.from(await this.catalog.get(id));
  }

  @Put(':id')
  @ApiOkResponse({ type: RepairServiceResponse })
  @ApiNotFoundResponse()
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RepairServiceRequest,
  ): Promise<RepairServiceResponse> {
    return RepairServiceResponse.from(await this.catalog.update(id, toRepairServiceData(body)));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.catalog.delete(id);
  }
}
