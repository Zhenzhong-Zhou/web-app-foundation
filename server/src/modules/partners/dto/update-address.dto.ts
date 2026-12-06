import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { trim } from '../../../common/dto/trim';
import { upper } from '../../../common/dto/upper';
import { defineMessage, rule } from '../../../i18n/validation';

/**
 * Written out rather than PartialType(CreateAddressDto), matching
 * UpdatePartnerDto: every DTO in this codebase states its own shape, and one
 * file inheriting where the rest do not is a style a reader has to learn twice.
 *
 * Every field is optional here and only here — an address with no line1 is not
 * creatable, but a PATCH that only moves the default flag should not have to
 * resend the street.
 */
export class UpdateAddressDto {
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  label?: string;

  /**
   * Never null: ValidateIf rather than IsOptional, which lets a null
   * through to the NOT NULL column as a 500 (#307's 29).
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  line1?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  line2?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  region?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(32)
  postalCode?: string;

  /** Never null, as `line1`. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @upper()
  @IsString()
  @Matches(/^[A-Z]{2}$/, {
    message: rule(
      defineMessage({
        id: 'validation.countryCode',
        defaultMessage: 'Enter the country as two letters, such as CA or US.',
      }),
    ),
  })
  country?: string;

  /** Never null, as `line1`. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isBilling?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isShipping?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isDefault?: boolean;
}
