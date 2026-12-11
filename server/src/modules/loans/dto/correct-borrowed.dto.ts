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
  MinLength,
  ValidateNested,
} from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { trim } from '../../../common/dto/trim';
import {
  BORROWED_PURPOSES,
  type BorrowedPurpose,
} from '../../../database/schema';
import { BorrowedRecordLineDto } from './record-borrowed.dto';

/**
 * A line as Edit… sends it (ADR-099, R7; S19a): one already on the record
 * by its `id`, kept with its History, or a new one without.
 */
export class BorrowedRecordEditLineDto extends BorrowedRecordLineDto {
  /** The line it changes; left out for a new line. */
  @IsOptional()
  @IsUUID()
  id?: string;
}

/**
 * A borrowed record changed by Edit… (S19a): each field sent replaces what
 * it has, an empty text clearing it, and lines sent replace every line, a
 * line with its id kept. While nothing stands given back or lost, all of
 * them; after that, the contact, their reference and the note alone, until
 * the record is closed. The day to give back changes by Move the day….
 */
export class UpdateBorrowedRecordDto {
  /** Whose goods they are. */
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  @IsOptional()
  @IsIn(BORROWED_PURPOSES)
  purpose?: BorrowedPurpose;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  contact?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  theirReference?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  conditionOnArrival?: string;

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
  @Type(() => BorrowedRecordEditLineDto)
  lines?: BorrowedRecordEditLineDto[];
}

/**
 * Move the day… on a borrowed record (R7 as R6, E8; S19a): the new day to
 * give back, and why, kept in its History and out of the audit payload
 * (ADR-018).
 */
export class MoveGiveBackDayDto {
  /** YYYY-MM-DD: today or later, in the organization's days. */
  @IsCalendarDay()
  giveBackBy!: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

/**
 * Cancel record… (S19a): why, kept on the record and out of the audit
 * payload (ADR-018).
 */
export class CancelBorrowedRecordDto {
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

/**
 * Undo the last give-back, or Undo lost or damaged (S19a): the one the
 * page showed, by its id, so one recorded meanwhile is never undone by
 * mistake, and why, kept on it alone.
 */
export class UndoSettlementDto {
  @IsUUID()
  settlementId!: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
