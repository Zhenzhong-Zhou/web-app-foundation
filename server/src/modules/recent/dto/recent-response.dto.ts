import { ApiProperty } from '@nestjs/swagger';

import {
  LENT_RECORD_KINDS,
  type LentRecordKind,
  type RecentKind,
} from '../../../database/schema';

/**
 * The person's recently opened records as the API returns them (ADR-068),
 * described for the OpenAPI document by the CLI plugin.
 */

export class RecentEntry {
  kind!: RecentKind;
  id!: string;
  /** Null where the record has no name yet: a draft invoice. */
  title!: string | null;
  detail!: string | null;
  /**
   * A lent record's kind, so a consignment record is named as one
   * (ADR-099, amended, R11); null for other kinds.
   */
  @ApiProperty({ enum: LENT_RECORD_KINDS, nullable: true })
  lentKind!: LentRecordKind | null;
  openedAt!: Date;
}

/** GET /recent. */
export class RecentList {
  recent!: RecentEntry[];
}
