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
import { VehicleService } from '../../application/vehicle.service';
import {
  CreateVehicleRequest,
  ListVehiclesQuery,
  UpdateVehicleRequest,
  VehicleResponse,
} from './registry.dto';

@AdminController('vehicles', 'Vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehicleService) {}

  @Post()
  @ApiCreatedResponse({ type: VehicleResponse })
  @ApiConflictResponse({ description: 'License plate already registered' })
  async create(@Body() body: CreateVehicleRequest): Promise<VehicleResponse> {
    return VehicleResponse.from(await this.vehicles.create(body));
  }

  @Get()
  @ApiOkResponse({ type: [VehicleResponse] })
  async list(@Query() query: ListVehiclesQuery): Promise<VehicleResponse[]> {
    return (await this.vehicles.list(query)).map(VehicleResponse.from);
  }

  @Get(':id')
  @ApiOkResponse({ type: VehicleResponse })
  @ApiNotFoundResponse()
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<VehicleResponse> {
    return VehicleResponse.from(await this.vehicles.get(id));
  }

  @Put(':id')
  @ApiOkResponse({ type: VehicleResponse })
  @ApiNotFoundResponse()
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVehicleRequest,
  ): Promise<VehicleResponse> {
    return VehicleResponse.from(await this.vehicles.update(id, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Vehicle is referenced by service orders' })
  delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.vehicles.delete(id);
  }
}
