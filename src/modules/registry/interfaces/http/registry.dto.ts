import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Customer } from '../../domain/customer';
import { Vehicle } from '../../domain/vehicle';

// ---------- Customers ----------

export class UpdateCustomerRequest {
  @ApiProperty({ example: 'Maria Souza' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: 'maria@email.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+55 11 91234-5678' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

export class CreateCustomerRequest extends UpdateCustomerRequest {
  @ApiProperty({ description: 'CPF or CNPJ, masked or not', example: '529.982.247-25' })
  @IsString()
  @IsNotEmpty()
  document: string;
}

export class CustomerResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty({ example: '52998224725' }) document: string;
  @ApiProperty({ enum: ['CPF', 'CNPJ'] }) documentType: string;
  @ApiProperty({ nullable: true }) email: string | null;
  @ApiProperty({ nullable: true }) phone: string | null;

  static from(customer: Customer): CustomerResponse {
    return {
      id: customer.id,
      name: customer.name,
      document: customer.document.value,
      documentType: customer.document.type,
      email: customer.email,
      phone: customer.phone,
    };
  }
}

// ---------- Vehicles ----------

export class UpdateVehicleRequest {
  @ApiProperty({ example: 'Volkswagen' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  brand: string;

  @ApiProperty({ example: 'Gol 1.0' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  model: string;

  @ApiProperty({ example: 2019 })
  @IsInt()
  year: number;
}

export class NewVehicleRequest extends UpdateVehicleRequest {
  @ApiProperty({ description: 'Legacy (ABC1234) or Mercosul (ABC1D23)', example: 'BRA2E19' })
  @IsString()
  @IsNotEmpty()
  licensePlate: string;
}

export class CreateVehicleRequest extends NewVehicleRequest {
  @ApiProperty()
  @IsUUID()
  customerId: string;
}

export class ListVehiclesQuery {
  @ApiPropertyOptional({ description: 'Filter by owner' })
  @IsOptional()
  @IsUUID()
  customerId?: string;
}

export class VehicleResponse {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'BRA2E19' }) licensePlate: string;
  @ApiProperty() brand: string;
  @ApiProperty() model: string;
  @ApiProperty() year: number;
  @ApiProperty() customerId: string;

  static from(vehicle: Vehicle): VehicleResponse {
    return {
      id: vehicle.id,
      licensePlate: vehicle.licensePlate.value,
      brand: vehicle.brand,
      model: vehicle.model,
      year: vehicle.year,
      customerId: vehicle.customerId,
    };
  }
}
