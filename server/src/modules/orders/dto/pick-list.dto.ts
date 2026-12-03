import { IsUUID } from 'class-validator';

/** A pick list to print for a sale (ADR-097, R6). */
export class PrintPickListDto {
  /**
   * The place to pick from, as Ship from takes it: an exact place, or a
   * site or zone whose places marked available are walked, each line one
   * lot on one shelf in path order (ADR-097, R4).
   */
  @IsUUID()
  fromLocationId!: string;
}
