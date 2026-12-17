import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { IsCurrencyCode } from '../../../common/dto/currency';
import {
  IsNonNegativeDecimal,
  IsPositiveDecimal,
} from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';

/**
 * How many of one of the record's lots the store sold, chosen by hand:
 * one the record has at the store. No place: the goods leave from the
 * store's place, which the record names (ADR-099, amended, R4).
 */
export class ReportSoldLotDto {
  @IsUUID()
  lotId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;
}

/**
 * How many of one of the record's lines the store sold, and at what price
 * (R4, CQ3a): the price proposed from the store's list, or typed; a line
 * with none is refused at its line, since a sale is priced before it is
 * confirmed (ADR-046).
 */
export class ReportSoldLineDto {
  @IsUUID()
  lineId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  @IsOptional()
  @IsString()
  @IsNonNegativeDecimal()
  unitPrice?: string;

  /** Required whenever a price is given, as on an order's line. */
  @IsOptional()
  @trim()
  @IsString()
  @IsCurrencyCode()
  currency?: string;

  /**
   * Lots chosen by hand, adding up to the quantity; none, and the
   * record's lots at the store are taken earliest expiry first.
   */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ReportSoldLotDto)
  lots?: ReportSoldLotDto[];
}

/**
 * Report sold (ADR-099, amended, R4, CE1): what the store says it sold,
 * its own number for the report, and the last day the report covers. It
 * names no place (step 5's interceptor reads none).
 */
export class ReportSoldDto {
  /** The store's own number for its report, kept in the audit payload as typed (CS37b). */
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  reportNumber?: string;

  /** YYYY-MM-DD, the last day the store's report covers (ADR-052). */
  @IsCalendarDay()
  soldThrough!: string;

  /**
   * YYYY-MM-DD, the next report due, where it moves at this report
   * (CS8a): held to Move the day's own check; the day the record has
   * already moves nothing, and nor does a report that closes the record.
   */
  @IsOptional()
  @IsCalendarDay()
  expectedBack?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReportSoldLineDto)
  lines!: ReportSoldLineDto[];
}

/** Report sold's read: whether a report number was recorded before (CE10). */
export class ReportSoldQueryDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  reportNumber?: string;
}
