import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateQuotationDto {
  @ApiProperty({ example: 'clx_category_machinery' })
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @ApiProperty({ example: '2x Industrial Air Compressors (10 Bar)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title: string;

  @ApiProperty({
    example: { capacityLiters: 500, voltage: '380V', quantity: 2 },
  })
  @IsObject()
  requirements: Record<string, unknown>;
}

export class SubmitQuoteDto {
  @ApiProperty({ example: 145000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number;

  @ApiProperty({ example: 14 })
  @IsInt()
  @Min(1)
  leadTimeDays: number;

  @ApiProperty({ required: false, example: 'Includes 12-month warranty' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
