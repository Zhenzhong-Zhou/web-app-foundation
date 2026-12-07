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
  ValidateIf,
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
  /**
   * Left out to keep it; never null: ValidateIf rather than IsOptional,
   * which lets a null through to the NOT NULL column as a 500 (#307's 29).
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  /** Null clears it, as Edit does when it is emptied (#307's 2). */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(64)
  code?: string | null;

  /** Null clears it, as `code`. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(64)
  taxId?: string | null;

  /** ADR-049. Null clears it; the service checks the list's direction. */
  @IsOptional()
  @IsUUID()
  salePriceListId?: string | null;

  @IsOptional()
  @IsUUID()
  purchasePriceListId?: string | null;

  /** Null clears it, as `code`. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  /** Never null, as `name`. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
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

  /**
   * The two marks (ADR-026's amendment for #818), set or cleared; left
   * out, each stays as it is. Never null, as in CreatePartnerDto.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isCustomer?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isSupplier?: boolean;
}
