import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { IsPositiveDecimal } from '../../../common/dto/decimal';
import { trim } from '../../../common/dto/trim';
import { defineMessage, rule } from '../../../i18n/validation';

class ShipLotDto {
  @IsUUID()
  lotId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  /**
   * The shelf it leaves from: one the shipment draws on, inside Ship from
   * or Ship from itself. None: the lot's shelves there, in path order
   * (ADR-097, S3).
   */
  @IsOptional()
  @IsUUID()
  locationId?: string;
}

/**
 * One order line in a shipment. A line left out of the list is not shipped
 * this time — partial shipments are the normal case, not an exception.
 */
class ShipLineDto {
  @IsUUID()
  lineId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;

  /**
   * Hand-picked lots, replacing earliest-expiry-first for this line only. They
   * must add up to `quantity`, and none may have expired (ADR-097); the
   * server checks, in SQL.
   */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ShipLotDto)
  lots?: ShipLotDto[];
}

/** What would ship, without the lots: the preview computes those. */
class PreviewLineDto {
  @IsUUID()
  lineId!: string;

  @IsString()
  @IsPositiveDecimal()
  quantity!: string;
}

export class ShipOrderDto {
  /**
   * Ship from: an exact place, or one with places inside it, a site or a
   * zone, whose places marked available are drawn on, each lot leaving
   * its own shelf (ADR-097, R4).
   */
  @IsUUID()
  fromLocationId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique((line?: ShipLineDto) => line?.lineId, {
    message: rule(
      defineMessage({
        id: 'validation.shipmentLineTwice',
        defaultMessage:
          'A line appears twice in one shipment — send its total once',
      }),
    ),
  })
  @ValidateNested({ each: true })
  @Type(() => ShipLineDto)
  lines!: ShipLineDto[];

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

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;

  /**
   * Why the shipment differs from the pick list it follows (ADR-097,
   * R15). The server decides whether it differs: kept only where it does,
   * and needed there while the organization ships from a printed list.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  differsReason?: string;

  /**
   * The names signed on the pick list it follows, as typed (ADR-097,
   * R16): kept only where the shipment follows a list, and needed there
   * by the organization's switches, Checked by then another name.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  pickedBy?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  checkedBy?: string;
}

export class PreviewShipmentDto {
  /** As a shipment's: an exact place, or one with places inside it. */
  @IsUUID()
  fromLocationId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PreviewLineDto)
  lines!: PreviewLineDto[];
}
