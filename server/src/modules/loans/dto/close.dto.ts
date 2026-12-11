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
import { CLOSE_OUTCOMES, type CloseOutcome } from '../../../database/schema';

/**
 * How many of a line, or of one of its lots, will not come back, and what
 * became of them (ADR-099, R5): lost or damaged, written off, or handed
 * out, as a sample. A lot partly lost and partly handed out: two piles.
 */
export class ClosePileDto {
  @IsUUID()
  lineId!: string;

  /** One of the lots the record lent of the line's item; none without lots. */
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  @IsIn(CLOSE_OUTCOMES)
  outcome!: CloseOutcome;

  /** What happened: required for lost or damaged, as a correction's is. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Close what will not come back (R5): a pile each; the rest stays lent. */
export class CloseDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ClosePileDto)
  piles!: ClosePileDto[];
}

/**
 * Undo a close (R5): the one the page showed, by its id, and why, kept on
 * the close alone.
 */
export class UndoCloseDto {
  @IsUUID()
  closeId!: string;

  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
