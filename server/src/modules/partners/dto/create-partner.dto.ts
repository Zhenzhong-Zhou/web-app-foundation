import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { IsLocale } from '../../../common/dto/locale';
import { trim } from '../../../common/dto/trim';
import type { Locale } from '../../../common/locales';

/** Ten years: a customer's minimum is never longer than a shelf life. */
export const MAX_DAYS_LEFT = 3650;

export class CreatePartnerDto {
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  /**
   * The organization's own reference — a supplier number from their accounting
   * package, a customer code. Typed rather than generated for the same reason a
   * SKU is (ADR-023): they already have one, and a second machine-made
   * identifier means every partner has two names.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(64)
  code?: string;

  /**
   * VAT, GST, EIN — whatever the jurisdiction calls it. Not validated, because
   * a format check that covers every country is a format check nobody can
   * write, and rejecting a valid number is worse than storing an invalid one.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(64)
  taxId?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /**
   * The languages this partner's documents print in, when they differ from
   * the organization's (ADR-054). A whole pair or nothing: a second needs a
   * first, never the same one. Null on the first means the organization's.
   */
  @IsOptional()
  @IsLocale()
  documentLanguage?: Locale | null;

  @IsOptional()
  @IsLocale()
  documentSecondLanguage?: Locale | null;

  /**
   * The days a lot must have left on the day it ships to this customer
   * (ADR-097, 2a): picking for its sales leaves out a lot with fewer.
   * Null or left out for none.
   */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_DAYS_LEFT)
  minDaysLeft?: number | null;

  /**
   * Ticked as a customer, a supplier, both or neither (ADR-026's amendment
   * for #818): each only puts the partner first where one is chosen. Left
   * out, false; never null, which IsOptional would let through to the NOT
   * NULL column as a 500.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isCustomer?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isSupplier?: boolean;
}
