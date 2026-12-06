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

/**
 * How much of a line, or of one of its lots, leaves one shelf: a shelf for
 * each lot, as Ship's lot table sends them (ADR-098, R3).
 */
export class ShipBackPlaceDto {
  @IsUUID()
  lineId!: string;

  /** One of the line's lots; none for an item without lots. */
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @IsUUID()
  locationId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;
}

/**
 * The ship back's details, free text as a shipment's are, each optional
 * and up to the lengths a shipment's take (ADR-098, R3; UpdateShipmentDto).
 */
export class ShipBackDetailsDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  carrier?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  trackingNumber?: string;

  /** The name on the signed paper. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  collectedBy?: string;
}

/**
 * Ship back (ADR-098, R3): the shelves each line and lot leaves from, or
 * none for the server's own proposal, and the details.
 */
export class ShipBackDto extends ShipBackDetailsDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ShipBackPlaceDto)
  places?: ShipBackPlaceDto[];
}

/** Undo ship back (R4): why, required, kept on the return alone. */
export class UndoShipBackDto {
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
