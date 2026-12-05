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
  ValidateNested,
} from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { IsCurrencyCode } from '../../../common/dto/currency';
import { IsNonNegativeDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import {
  SUPPLIER_CREDIT_KINDS,
  SUPPLIER_RETURN_ANSWERS,
  type SupplierCreditKind,
  type SupplierReturnAnswer,
} from '../../../database/schema';

/** What the supplier answered for one line: Credit, Replace or Nothing. */
export class SupplierAnswerLineDto {
  @IsUUID()
  lineId!: string;

  @IsIn(SUPPLIER_RETURN_ANSWERS)
  answer!: SupplierReturnAnswer;
}

/**
 * How the credit came in one currency (ADR-098, 13a): a credit note, a
 * refund or an amount taken off their invoice, with their reference, its
 * date and its amount before tax, and why it differs from what was
 * expected.
 */
export class SupplierCreditDto {
  @trim()
  @IsString()
  @IsCurrencyCode()
  currency!: string;

  @IsIn(SUPPLIER_CREDIT_KINDS)
  kind!: SupplierCreditKind;

  /** The number on their credit note, refund or invoice. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  reference?: string;

  /** YYYY-MM-DD (ADR-052). */
  @IsCalendarDay()
  creditDate!: string;

  @IsString()
  @IsNonNegativeDecimal()
  amount!: string;

  /** Why it differs: a restocking fee, freight. Kept off the audit payload. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/**
 * The supplier's answer (ADR-098, R5): every line's, and for the lines that
 * say Credit, how the credit came, one a currency. The return closes.
 */
export class RecordSupplierAnswerDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SupplierAnswerLineDto)
  lines!: SupplierAnswerLineDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SupplierCreditDto)
  credits?: SupplierCreditDto[];
}
