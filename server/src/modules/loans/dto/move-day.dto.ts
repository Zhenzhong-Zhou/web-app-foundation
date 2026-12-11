import { IsString, MaxLength, MinLength } from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { trim } from '../../../common/dto/trim';

/** Move the day…'s preview (ADR-099, R6, S12a): the day it would move to. */
export class MoveDayPreviewQueryDto {
  /** YYYY-MM-DD (ADR-052). */
  @IsCalendarDay()
  expectedBack!: string;
}

/**
 * Move the day… (ADR-099, R6, E8): the new day expected back, and why.
 * Why stays on the record's History, out of the audit payload (ADR-018).
 */
export class MoveDayDto extends MoveDayPreviewQueryDto {
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
