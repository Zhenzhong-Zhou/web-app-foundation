import { IntersectionType } from '@nestjs/swagger';
import { IsBooleanString, IsIn, IsOptional, IsUUID } from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { SearchQueryDto } from '../../../common/dto/search-query.dto';
import { SortedPageQueryDto } from '../../../common/dto/sorted-page-query.dto';
import {
  LENT_PURPOSES,
  LENT_RECORD_STATUSES,
  type LentPurpose,
  type LentRecordStatus,
} from '../../../database/schema';

/**
 * The list's two quick filters of the day expected back (ADR-099, R6,
 * E2): Late, lent and past its day; Soon, lent and due back within 7
 * days, today among them.
 */
export const LENT_DUE_FILTERS = ['late', 'soon'] as const;

export type LentDueFilter = (typeof LENT_DUE_FILTERS)[number];

/**
 * Lent and borrowed, Lent's filters (ADR-099, R6, R8): Late or Due back
 * within 7 days, by status and by why, by the partner who holds the goods
 * (S22a), the day raised, and a search over
 * the number, the holder, an item's names and code and a lot's codes
 * (ADR-056). Paged by the cursor its sort's keys make (sorted-page.ts),
 * the longest late first.
 */
export class LentRecordFiltersDto extends SearchQueryDto {
  /** Absent means every day: neither quick filter. */
  @IsOptional()
  @IsIn(LENT_DUE_FILTERS)
  due?: LentDueFilter;

  /** Absent means every status: All. */
  @IsOptional()
  @IsIn(LENT_RECORD_STATUSES)
  status?: LentRecordStatus;

  @IsOptional()
  @IsIn(LENT_PURPOSES)
  purpose?: LentPurpose;

  /**
   * The partner who holds the goods (S22a): a partner's page's Lent to
   * them, and its See all. Our own people are no partner, so never kept.
   */
  @IsOptional()
  @IsUUID()
  partnerId?: string;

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

export class ListLentRecordsDto extends IntersectionType(
  LentRecordFiltersDto,
  SortedPageQueryDto,
) {
  /**
   * 'true' for a read that never shows the value lent, as a partner's
   * page (review 16): its statement is left out, as for a reader without
   * costs.view.
   */
  @IsOptional()
  @IsBooleanString()
  withoutValue?: string;
}
