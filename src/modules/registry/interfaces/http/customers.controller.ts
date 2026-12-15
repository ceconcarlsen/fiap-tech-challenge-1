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
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import { AdminController } from '../../../identity/interfaces/http/admin-controller.decorator';
import { CustomerService } from '../../application/customer.service';
import { CreateCustomerRequest, CustomerResponse, UpdateCustomerRequest } from './registry.dto';

@AdminController('customers', 'Customers')
export class CustomersController {
  constructor(private readonly customers: CustomerService) {}

  @Post()
  @ApiCreatedResponse({ type: CustomerResponse })
  @ApiConflictResponse({ description: 'Document already registered' })
  async create(@Body() body: CreateCustomerRequest): Promise<CustomerResponse> {
    return CustomerResponse.from(await this.customers.create(body));
  }

  @Get()
  @ApiOkResponse({ type: [CustomerResponse] })
  async list(): Promise<CustomerResponse[]> {
    return (await this.customers.list()).map(CustomerResponse.from);
  }

  @Get('by-document/:document')
  @ApiOkResponse({ type: CustomerResponse })
  @ApiNotFoundResponse()
  async getByDocument(@Param('document') document: string): Promise<CustomerResponse> {
    return CustomerResponse.from(await this.customers.getByDocument(document));
  }

  @Get(':id')
  @ApiOkResponse({ type: CustomerResponse })
  @ApiNotFoundResponse()
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<CustomerResponse> {
    return CustomerResponse.from(await this.customers.get(id));
  }

  @Put(':id')
  @ApiOkResponse({ type: CustomerResponse })
  @ApiNotFoundResponse()
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateCustomerRequest,
  ): Promise<CustomerResponse> {
    return CustomerResponse.from(await this.customers.update(id, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'Customer has vehicles or service orders' })
  delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.customers.delete(id);
  }
}
