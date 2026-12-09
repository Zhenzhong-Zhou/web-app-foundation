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
import { IsPositiveDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import {
  BORROWED_PURPOSES,
  type BorrowedPurpose,
} from '../../../database/schema';

/**
 * One thing borrowed (ADR-099, R7, A6): an item of ours by `variantId`, or
 * a few words in `description` where it is none, never both; how many; its
 * lot or serial as printed on it; and where it is kept, a place of our own.
 */
export class BorrowedRecordLineDto {
  /** The item, where it is one of ours; left out for words. */
  @IsOptional()
  @IsUUID()
  variantId?: string;

  /** What it is, where it is no item of ours: "Moisture analyser, MA-50". */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  /** Its lot or serial, as printed on it. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  lotOrSerial?: string;

  /** Where it is kept: a place of our own, so a count does not take it. */
  @IsUUID()
  locationId!: string;
}

/**
 * Borrowed goods recorded (ADR-099, R7): from a partner, why, a contact,
 * the day to give them back, their reference, their condition on arrival,
 * a note, and what. Nothing enters stock.
 */
export class RecordBorrowedDto {
  /** Whose goods they are. */
  @IsUUID()
  partnerId!: string;

  @IsIn(BORROWED_PURPOSES)
  purpose!: BorrowedPurpose;

  /** Whom to call about the goods. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  contact?: string;

  /** YYYY-MM-DD: today or later, in the organization's days. */
  @IsCalendarDay()
  giveBackBy!: string;

  /** The owner's own number for the loan. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  theirReference?: string;

  /** How the goods were when they arrived (E6). */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  conditionOnArrival?: string;

  /** Required where why is Other. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BorrowedRecordLineDto)
  lines!: BorrowedRecordLineDto[];
}

/** How many of a line go back to the owner, or are lost or damaged here. */
export class BorrowedPartDto {
  @IsUUID()
  lineId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;
}

/** Give back… (R7): what goes back to its owner today; the rest stays. */
export class GiveBackDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BorrowedPartDto)
  lines!: BorrowedPartDto[];
}

/**
 * Lost or damaged here (R7, E6): how many, what happened, kept on the
 * record and out of the audit payload (ADR-018), and the day the owner
 * was told, today or before.
 */
export class LostOrDamagedDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BorrowedPartDto)
  lines!: BorrowedPartDto[];

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  whatHappened!: string;

  /** YYYY-MM-DD: the day the owner was told, today or before. */
  @IsCalendarDay()
  ownerToldOn!: string;
}
