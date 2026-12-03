import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { IsLocale } from '../../../common/dto/locale';
import { trim } from '../../../common/dto/trim';
import type { Locale } from '../../../common/locales';
import { MAX_DAYS_LEFT } from './create-partner.dto';

/**
 * Not PartialType(CreatePartnerDto): isActive belongs here and nowhere else. A
 * partner is retired rather than deleted — one referenced by an order cannot be
 * removed without inventing gaps in the history the order exists to record — so
 * the flag only ever changes after creation.
 */
export class UpdatePartnerDto {
  @IsOptional()
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(64)
  code?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(64)
  taxId?: string;

  /** ADR-049. Null clears it; the service checks the list's direction. */
  @IsOptional()
  @IsUUID()
  salePriceListId?: string | null;

  @IsOptional()
  @IsUUID()
  purchasePriceListId?: string | null;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /**
   * The languages this partner's documents print in, when they differ from
   * the organization's (ADR-054). A whole pair or nothing: a second needs a
   * first, never the same one. Null on the first means the organization's; a
   * side left out is checked against the one stored.
   */
  @IsOptional()
  @IsLocale()
  documentLanguage?: Locale | null;

  @IsOptional()
  @IsLocale()
  documentSecondLanguage?: Locale | null;

  /**
   * The days a lot must have left on the day it ships to this customer
   * (ADR-097, 2a). Null clears it; left out, it stays as it is.
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_DAYS_LEFT)
  minDaysLeft?: number | null;
}
