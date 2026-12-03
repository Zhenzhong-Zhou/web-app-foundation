import { IsOptional, IsString, MaxLength } from 'class-validator';

import { trim } from '../../../common/dto/trim';

/**
 * Edit shipment details (ADR-097, S15a): the carrier and the tracking
 * number, which often come after the goods are packed. A field left out
 * stays as it is; an empty one clears it. As Ship takes them, at most 100
 * characters each.
 */
export class UpdateShipmentDto {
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
}
