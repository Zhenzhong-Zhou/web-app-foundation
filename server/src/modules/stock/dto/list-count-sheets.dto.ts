import { IsIn, IsOptional } from 'class-validator';

import { SortedPageQueryDto } from '../../../common/dto/sorted-page-query.dto';
import { COUNT_SHEET_STATUSES } from '../../../database/schema';

/**
 * The list's filter by status (ADR-101, R11): Open, a sheet Counting or To
 * review, or one status.
 */
export const COUNT_SHEET_FILTERS = ['open', ...COUNT_SHEET_STATUSES] as const;

export type CountSheetFilter = (typeof COUNT_SHEET_FILTERS)[number];

/** Inventory, Count sheets: its filter, a page at a time. */
export class ListCountSheetsDto extends SortedPageQueryDto {
  /** Absent means every status: All. */
  @IsOptional()
  @IsIn(COUNT_SHEET_FILTERS)
  status?: CountSheetFilter;
}
