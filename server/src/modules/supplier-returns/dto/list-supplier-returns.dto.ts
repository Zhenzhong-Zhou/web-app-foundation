import { IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { SearchQueryDto } from '../../../common/dto/search-query.dto';
import { SortedPageQueryDto } from '../../../common/dto/sorted-page-query.dto';
import {
  SUPPLIER_RETURN_STATUSES,
  type SupplierReturnStatus,
} from '../../../database/schema';

/**
 * Returns, To suppliers' filters (ADR-098, R8): by status, supplier and
 * purchase, the day raised, and a search over either number, the supplier,
 * an item's names and code and a lot's codes (ADR-056). Paged by the
 * cursor its sort's keys make (sorted-page.ts), the longest wait first.
 */
export class SupplierReturnFiltersDto extends SearchQueryDto {
  /** Absent means every status: All. */
  @IsOptional()
  @IsIn(SUPPLIER_RETURN_STATUSES)
  status?: SupplierReturnStatus;

  /** A supplier's returns. */
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  /** A purchase's returns, for its Returns tab. */
  @IsOptional()
  @IsUUID()
  orderId?: string;

  /**
   * The day raised, in the organization's days (ADR-072), from and to
   * both included, either open (ADR-057).
   */
  @IsOptional()
  @IsCalendarDay()
  from?: string;

  @IsOptional()
  @IsCalendarDay()
  to?: string;
}

export class ListSupplierReturnsDto extends IntersectionType(
  SupplierReturnFiltersDto,
  SortedPageQueryDto,
) {}
