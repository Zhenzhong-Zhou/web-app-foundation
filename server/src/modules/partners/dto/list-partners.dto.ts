import { IsIn, IsOptional } from 'class-validator';

import { SearchQueryDto } from '../../../common/dto/search-query.dto';
import { PARTNER_KINDS, type PartnerKind } from '../../../shared/partner-kinds';

/**
 * What Partners lists (ADR-056, ADR-026's amendment for #818): those its
 * search finds, and only the customers or the suppliers when asked, by
 * the rule partner-kinds writes once.
 */
export class ListPartnersDto extends SearchQueryDto {
  /** `customer` or `supplier`: those who count as one, as each is labelled. */
  @IsOptional()
  @IsIn(PARTNER_KINDS)
  kind?: PartnerKind;
}
