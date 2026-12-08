import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { trim } from '../../../common/dto/trim';

/** Written out rather than PartialType — see UpdateAddressDto. */
export class UpdateContactDto {
  /**
   * Never null: ValidateIf rather than IsOptional, which lets a null
   * through to the NOT NULL column as a 500 (#307's 29).
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  role?: string;

  @IsOptional()
  @trim()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /** Never null, as `name`. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isPrimary?: boolean;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
