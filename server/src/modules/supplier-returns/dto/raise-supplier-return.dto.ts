import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { IsCurrencyCode } from '../../../common/dto/currency';
import {
  IsNonNegativeDecimal,
  IsPositiveDecimal,
} from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import {
  SUPPLIER_RETURN_ANSWERS,
  SUPPLIER_RETURN_REASONS,
  type SupplierReturnAnswer,
  type SupplierReturnReason,
} from '../../../database/schema';

/** How much of one lot goes back. */
export class SupplierReturnLotDto {
  @IsUUID()
  lotId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;
}

/**
 * One item going back (ADR-098): an item tracked by lot names its lots and
 * how much of each, which the server adds up; any other item its quantity.
 * An item is on a return once, which the server checks, naming its code.
 */
export class SupplierReturnLineDto {
  @IsUUID()
  variantId!: string;

  /** An item with no lots: how much goes back. Not sent for a tracked one. */
  @IsOptional()
  @IsString()
  @IsPositiveDecimal()
  quantity?: string;

  /** An item tracked by lot: its lots. Not sent for one without lots. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SupplierReturnLotDto)
  lots?: SupplierReturnLotDto[];

  @IsIn(SUPPLIER_RETURN_REASONS)
  reason!: SupplierReturnReason;

  /** Credit, Replace or Nothing. */
  @IsIn(SUPPLIER_RETURN_ANSWERS)
  answerWanted!: SupplierReturnAnswer;

  /**
   * The price for the credit expected, on a return with no purchase only:
   * one from a purchase is priced as its line was bought. Empty where none
   * was agreed; a currency with it, as an order line's.
   */
  @IsOptional()
  @IsString()
  @IsNonNegativeDecimal()
  unitPrice?: string;

  @IsOptional()
  @trim()
  @IsString()
  @IsCurrencyCode()
  currency?: string;
}

/** What a return says, raised or changed. */
export class SupplierReturnTermsDto {
  /** The supplier's own number for it, their RMA; added later if not yet. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  supplierReturnNumber?: string;

  /** Required where a line's reason is Other (ADR-098, A4). */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SupplierReturnLineDto)
  lines!: SupplierReturnLineDto[];
}

/**
 * A supplier return, raised (ADR-098, R1): from a purchase, naming it, and
 * then held to what it received; or with no purchase, naming the supplier,
 * and held to what is on hand.
 */
export class RaiseSupplierReturnDto extends SupplierReturnTermsDto {
  /** The purchase it goes back against. */
  @IsOptional()
  @IsUUID()
  orderId?: string;

  /** The supplier, for a return with no purchase; required then. */
  @ValidateIf((dto: RaiseSupplierReturnDto) => dto.orderId === undefined)
  @IsUUID()
  partnerId?: string;
}
