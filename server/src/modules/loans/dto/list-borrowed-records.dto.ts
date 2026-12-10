import { IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { SearchQueryDto } from '../../../common/dto/search-query.dto';
import { SortedPageQueryDto } from '../../../common/dto/sorted-page-query.dto';
import {
  BORROWED_PURPOSES,
  BORROWED_RECORD_STATUSES,
  type BorrowedPurpose,
  type BorrowedRecordStatus,
} from '../../../database/schema';
import { LENT_DUE_FILTERS, type LentDueFilter } from './list-lent-records.dto';

/**
 * Lent and borrowed, Borrowed's filters (ADR-099, R7, R8): Late or Due to
 * give back within 7 days, the two quick filters of the day as the Lent
 * tab has them; by status and by why, by the partner borrowed from
 * (S22a), the day recorded, and a search over
 * the number, the owner, an item's names and code, a line's words and its
 * lot or serial (ADR-056). Paged by the cursor its sort's keys make
 * (sorted-page.ts), the longest late first.
 */
export class BorrowedRecordFiltersDto extends SearchQueryDto {
  /** Absent means every day: neither quick filter. */
  @IsOptional()
  @IsIn(LENT_DUE_FILTERS)
  due?: LentDueFilter;

  /** Absent means every status: All. */
  @IsOptional()
  @IsIn(BORROWED_RECORD_STATUSES)
  status?: BorrowedRecordStatus;

  @IsOptional()
  @IsIn(BORROWED_PURPOSES)
  purpose?: BorrowedPurpose;

  /** The partner borrowed from (S22a): a partner's page's Borrowed from them. */
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  /**
   * The day recorded, in the organization's days (ADR-072), from and to
   * both included, either open (ADR-057).
   */
  @IsOptional()
  @IsCalendarDay()
  from?: string;

  @IsOptional()
  @IsCalendarDay()
  to?: string;
}

export class ListBorrowedRecordsDto extends IntersectionType(
  BorrowedRecordFiltersDto,
  SortedPageQueryDto,
) {}
