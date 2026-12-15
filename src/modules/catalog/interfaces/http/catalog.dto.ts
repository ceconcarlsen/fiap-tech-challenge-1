import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Money } from '../../../../shared/domain/value-objects/money';
import { Part, PartType } from '../../domain/part';
import { RepairService } from '../../domain/repair-service';

const toBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

// ---------- Repair services ----------

export class RepairServiceRequest {
  @ApiProperty({ example: 'Troca de óleo' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ example: 'Troca de óleo do motor e filtro' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ description: 'Price in BRL', example: 120.0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiPropertyOptional({ description: 'Estimated execution time in minutes', example: 45 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  estimatedMinutes?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ListRepairServicesQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  onlyActive?: boolean;
}

export class RepairServiceResponse {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true }) description: string | null;
  @ApiProperty({ example: 120.0 }) price: number;
  @ApiProperty({ nullable: true }) estimatedMinutes: number | null;
  @ApiProperty() active: boolean;

  static from(service: RepairService): RepairServiceResponse {
    return {
      id: service.id,
      name: service.name,
      description: service.description,
      price: service.price.reais,
      estimatedMinutes: service.estimatedMinutes,
      active: service.active,
    };
  }
}

export const toRepairServiceData = (body: RepairServiceRequest) => ({
  ...body,
  price: Money.fromReais(body.price),
});

// ---------- Parts and supplies ----------

export class UpdatePartRequest {
  @ApiProperty({ example: 'Óleo 5W30 sintético (1L)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: PartType, example: PartType.SUPPLY })
  @IsEnum(PartType)
  type: PartType;

  @ApiProperty({ description: 'Unit price in BRL', example: 45.9 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @ApiProperty({ description: 'Low-stock alert threshold', example: 10 })
  @IsInt()
  @Min(0)
  minimumStock: number;
}

export class CreatePartRequest extends UpdatePartRequest {
  @ApiProperty({ example: 'OLEO-5W30-1L' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  sku: string;

  @ApiProperty({ description: 'Initial quantity on hand', example: 50 })
  @IsInt()
  @Min(0)
  stockQuantity: number;
}

export class StockEntryRequest {
  @ApiProperty({ example: 20 })
  @IsInt()
  @IsPositive()
  quantity: number;
}

export class ListPartsQuery {
  @ApiPropertyOptional({ description: 'Only parts at or below the minimum stock' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  belowMinimum?: boolean;
}

export class PartResponse {
  @ApiProperty() id: string;
  @ApiProperty() sku: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: PartType }) type: PartType;
  @ApiProperty({ example: 45.9 }) price: number;
  @ApiProperty() stockQuantity: number;
  @ApiProperty() minimumStock: number;
  @ApiProperty() belowMinimum: boolean;

  static from(part: Part): PartResponse {
    return {
      id: part.id,
      sku: part.sku,
      name: part.name,
      type: part.type,
      price: part.price.reais,
      stockQuantity: part.stockQuantity,
      minimumStock: part.minimumStock,
      belowMinimum: part.isBelowMinimum,
    };
  }
}
