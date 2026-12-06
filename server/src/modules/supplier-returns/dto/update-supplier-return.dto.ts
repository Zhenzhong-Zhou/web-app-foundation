import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { trim } from '../../../common/dto/trim';
import { SupplierReturnLineDto } from './raise-supplier-return.dto';

/**
 * A supplier return changed while it is open (ADR-098, A3): each field
 * sent replaces what it has, an empty text clearing it, and lines sent
 * replace every line, held to the same limits as when raised. Its purchase
 * or supplier never changes: a different one is a different return. Sent
 * alone, the supplier's return number is taken once shipped back too.
 */
export class UpdateSupplierReturnDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  supplierReturnNumber?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SupplierReturnLineDto)
  lines?: SupplierReturnLineDto[];
}
