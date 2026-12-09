import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { IsPositiveDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';

/** Hand over's proposal (ADR-099, R3): the place its lots are taken from. */
export class HandOverPlanQueryDto {
  /** Take from: a site, or a place inside one, whose shelves are walked. */
  @IsUUID()
  fromLocationId!: string;
}

/**
 * How much of a line, or of one of its lots, leaves one shelf, chosen by
 * hand (R3): any lot of the item and any place, an expired lot or a place
 * not available among them.
 */
export class HandOverPickDto {
  @IsUUID()
  lineId!: string;

  /** One of the item's lots; none for an item without lots. */
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @IsUUID()
  locationId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;
}

/** Received by, given at Hand over and corrected after (E4). */
export class HandOverDetailsDto {
  /** The name signed on the paper; empty clears it. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  receivedBy?: string;
}

/**
 * Hand over (ADR-099, R3): the place taken from, the name signed on the
 * paper, and the lots and shelves chosen by hand for any line, each such
 * line exactly; every other line takes the proposal from that place.
 */
export class HandOverDto extends HandOverDetailsDto {
  @IsUUID()
  fromLocationId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => HandOverPickDto)
  byHand?: HandOverPickDto[];
}

/** Undo hand-over (R3, E11): why, required, kept on the record alone. */
export class UndoHandOverDto {
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
