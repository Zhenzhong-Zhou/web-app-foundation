import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { IsNonNegativeDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import { COUNT_SHEET_WHYS, type CountSheetWhy } from '../../../database/schema';
import { COUNT_SHEET_MAX_LINES } from '../count-sheet-place';

/** One line's count, saved as its field is left (ADR-101, R3, R4). */
export class SaveCountDto {
  /** Zero is a count; null clears it to Not counted. */
  @ValidateIf((_dto, value) => value !== null)
  @IsString()
  @IsNonNegativeDecimal()
  countedQuantity!: string | null;
}

/** Stock found that the sheet does not list, as a line (ADR-101, R17). */
export class AddLineDto {
  /** The shelf it is on: the sheet's own place, or one under it. */
  @IsUUID()
  locationId!: string;

  @IsUUID()
  variantId!: string;

  /** One of the item's lots; null for an item without lots. */
  @ValidateIf((_dto, value) => value !== null)
  @IsUUID()
  lotId!: string | null;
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

/** Why one line differs, chosen at review (ADR-101, R16). */
export class SaveWhyDto {
  @ApiProperty({ enum: COUNT_SHEET_WHYS })
  @IsIn([...COUNT_SHEET_WHYS])
  why!: CountSheetWhy;

  /** What its correction says after the sheet's number; null for nothing. */
  @ValidateIf((_dto, value) => value !== null)
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  note!: string | null;
}
