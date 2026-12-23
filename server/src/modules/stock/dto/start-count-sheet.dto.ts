import { IsUUID } from 'class-validator';

/**
 * The place a count sheet is for (ADR-101, R2): a shelf, or a place with
 * places inside, which takes every shelf under it (K6a). Sent by Start,
 * and by the read New count sheet makes before it (S5a).
 */
export class StartCountSheetDto {
  @IsUUID()
  locationId!: string;
}
