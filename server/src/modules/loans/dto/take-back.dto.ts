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

import { IsPositiveDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import {
  TAKE_BACK_CONDITIONS,
  type TakeBackCondition,
} from '../../../database/schema';

/**
 * How many of a line, or of one of its lots, came back in one condition
 * onto one shelf (ADR-099, R4, E1). A lot may come back part Good onto a
 * shelf and part Damaged into quarantine: two piles.
 */
export class TakeBackPileDto {
  @IsUUID()
  lineId!: string;

  /** One of the lots the record lent of the line's item; none without lots. */
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  @IsIn(TAKE_BACK_CONDITIONS)
  condition!: TakeBackCondition;

  /** What is wrong: required for Damaged. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  note?: string;

  /**
   * The shelf it comes back to, a place of our own; one not available is
   * proposed for Damaged, so it cannot be shipped by mistake.
   */
  @IsUUID()
  toLocationId!: string;
}

/** Take back (R4): what came back today, a pile each; the rest stays. */
export class TakeBackDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => TakeBackPileDto)
  piles!: TakeBackPileDto[];
}

/**
 * Undo the last take-back (R4, E11): the one the page showed as the last,
 * so a take-back recorded meanwhile is never undone by mistake, and why,
 * kept on the take-back alone.
 */
export class UndoTakeBackDto {
  @IsUUID()
  takeBackId!: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
