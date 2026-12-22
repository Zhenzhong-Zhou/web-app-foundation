import { IsIn, IsISO8601, IsOptional, IsUUID } from 'class-validator';

import { KeysetQueryDto } from '../../../common/dto/keyset-query.dto';
import { SORT_ORDERS, type SortOrder } from '../../../common/sorted-page';
import { MOVEMENT_REASONS } from '../../../database/schema';

export class ListMovementsDto extends KeysetQueryDto {
  /**
   * The usual question is about one item — "why does this shelf say 47" — so
   * this is the filter the index is built for (ADR-025). Absent, the endpoint
   * answers "what happened lately" across the organisation instead.
   */
  @IsOptional()
  @IsUUID()
  variantId?: string;

  /**
   * Narrows to one lot. The row that opens the history dialog knows which lot
   * it is, and without this the header says "lot L2024-A" over every movement
   * of the variant — the answer to a different question, and the wrong one to
   * act on during a recall.
   */
  @IsOptional()
  @IsUUID()
  lotId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  /**
   * An order's movements (ADR-093, R24): what was received on it, shipped
   * on it and returned on it, by each movement's document. A reader
   * without orders.view is refused it, 403: the answer alone would tell
   * which movements belong to an order they may not see.
   */
  @IsOptional()
  @IsUUID()
  orderId?: string;

  /**
   * A supplier return's movements (ADR-098, R8): its ship back and the
   * undo of it, each naming the return, which Movements' find box reaches
   * by the return's number. Refused, 403, without orders.view, as an
   * order's are.
   */
  @IsOptional()
  @IsUUID()
  supplierReturnId?: string;

  /**
   * A lent record's movements (ADR-099, R10): its hand-over, take-backs,
   * closes and each undo, every one naming the record, which Movements'
   * find box reaches by the record's number. Seen with stock.view, as
   * the record is (A3).
   */
  @IsOptional()
  @IsUUID()
  lentRecordId?: string;

  /**
   * A count sheet's corrections (ADR-101, R9): what its Submit wrote, each
   * naming the sheet. Seen with stock.view, as the sheet is.
   */
  @IsOptional()
  @IsUUID()
  countSheetId?: string;

  @IsOptional()
  @IsIn([...MOVEMENT_REASONS])
  reason?: (typeof MOVEMENT_REASONS)[number];

  /**
   * When recorded, from (included) until (excluded), as ISO instants
   * (ADR-057): the client turns the reader's days into them. Not `before`,
   * which is the cursor.
   */
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true })
  until?: string;

  /**
   * Newest first unless asked; `asc` runs oldest first, as Movements'
   * When header pressed and the export read it, a stock card's order
   * (ADR-093, 87a). By when each was recorded, then by id, either way.
   */
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order?: SortOrder;
}
