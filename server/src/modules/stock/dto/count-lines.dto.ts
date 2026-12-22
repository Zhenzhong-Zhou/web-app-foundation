import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsString,
  IsUUID,
  ValidateIf,
} from 'class-validator';

import { IsNonNegativeDecimal } from '../../../common/dto/decimal';
import { COUNT_SHEET_MAX_LINES } from '../count-sheet-place';

/** One line's count, saved as its field is left (ADR-101, R3, R4). */
export class SaveCountDto {
  /** Zero is a count; null clears it to Not counted. */
  @ValidateIf((_dto, value) => value !== null)
  @IsString()
  @IsNonNegativeDecimal()
  countedQuantity!: string | null;
}

/** The lines Count again sends back (ADR-101, R5, J4). */
export class CountAgainDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(COUNT_SHEET_MAX_LINES)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  lineIds!: string[];
}
