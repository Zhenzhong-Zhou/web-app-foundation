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
import { IsPositiveDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import {
  LENT_PURPOSES,
  LENT_RECORD_KINDS,
  type LentPurpose,
  type LentRecordKind,
} from '../../../database/schema';

/**
 * One item lent and how many (ADR-099, R2): no shelf, and no lot but the
 * one asked for, which Hand over proposes first (D7a, S18a). An item is on
 * a record once, which the server checks, naming its code.
 */
export class LentRecordLineDto {
  @IsUUID()
  variantId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  /**
   * The lot asked for, where Lend… starts from a lot's page (S18a): one
   * of the item's lots. It holds nothing. Left out, none is asked for; a
   * change that leaves it out of a line removes it.
   */
  @IsOptional()
  @IsUUID()
  askedLotId?: string;
}

/**
 * A lent record raised (ADR-099, R2): held by a partner, named by
 * `partnerId`, or with none by our own people, named in `whoAndWhere`;
 * why, a contact, the day expected back, their reference, a note, and its
 * items. Nothing moves. A consignment record (ADR-099, amended, R2) is
 * held by a partner, the store, and asks no why: its day is the store's
 * next report.
 */
export class RaiseLentRecordDto {
  /**
   * A loan, or a consignment record, given here and never changed. Left
   * out, a loan.
   */
  @IsOptional()
  @IsIn(LENT_RECORD_KINDS)
  kind?: LentRecordKind;

  /** The partner who holds the goods; left out for our own people. */
  @IsOptional()
  @IsUUID()
  partnerId?: string;

  /**
   * Who of our own people holds them, and where: "Maria, sales car".
   * Required with no partner; never sent with one.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  whoAndWhere?: string;

  /** Why the goods go: a loan's, required; never sent for consignment. */
  @IsOptional()
  @IsIn(LENT_PURPOSES)
  purpose?: LentPurpose;

  /** Whom to call about the goods. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  contact?: string;

  /**
   * YYYY-MM-DD: today or later, in the organization's days. A consignment
   * record's is the day the store's next report is due.
   */
  @IsCalendarDay()
  expectedBack!: string;

  /** Their own number for it, a repair shop's ticket. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  theirReference?: string;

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
  @Type(() => LentRecordLineDto)
  lines!: LentRecordLineDto[];

  /**
   * The place asked for (S30a), where Lend… starts from a place's row in
   * Inventory or a lot's row under one: one of the organization's own
   * places, never a holder's. It holds nothing; Hand over chooses it where
   * it can hand over every line in full.
   */
  @IsOptional()
  @IsUUID()
  askedLocationId?: string;
}
