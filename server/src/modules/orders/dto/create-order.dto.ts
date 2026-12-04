import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { trim } from '../../../common/dto/trim';
import {
  ORDER_DIRECTIONS,
  type OrderDirection,
} from '../../../database/schema';
import { AddOrderLineDto } from './order-line.dto';

/**
 * A line of a new order is exactly a line added to an existing one — same
 * item, same terms, same rules — so it is that class under the name the
 * order's own DTO has always used.
 */
export class CreateOrderLineDto extends AddOrderLineDto {}

export class CreateOrderDto {
  @IsUUID()
  partnerId!: string;

  @IsIn([...ORDER_DIRECTIONS])
  direction!: OrderDirection;

  /** A sample rather than a sale. Sales only; refused on a purchase. */
  @IsOptional()
  @IsBoolean()
  isSample?: boolean;

  /**
   * Their number for this order, not ours — a supplier's confirmation code, a
   * customer's PO reference. Not unique, because two suppliers may reuse one.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  reference?: string;

  /** A calendar day, YYYY-MM-DD (ADR-052). */
  @IsOptional()
  @IsCalendarDay()
  expectedAt?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /**
   * For whoever picks a sale (ADR-097, R7): printed at the top of its pick
   * list and shown in Ship, never on a customer's document. A sale's
   * alone; empty clears it.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  pickingNote?: string;

  /**
   * Where a purchase is delivered: one of our sites (ADR-071, amended).
   * Purchases only. Null for none, so the purchase order prints the
   * registered address, as the update takes it. Left out, the
   * organization's one site, when it has exactly one; with several, none.
   */
  @IsOptional()
  @IsUUID()
  deliverToId?: string | null;

  /**
   * At least one, and created in the same transaction as the header
   * (ADR-027). An order with no lines is a document that orders nothing, and
   * a failure after the header insert would leave one behind — the same
   * reasoning as a product and its first variant.
   */
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderLineDto)
  lines!: CreateOrderLineDto[];
}
