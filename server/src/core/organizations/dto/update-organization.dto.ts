import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { ORGANIZATION_NAME_MAX_LENGTH } from '../../../common/dto/account-rules';
import { IsCurrencyCode } from '../../../common/dto/currency';
import { IsLocale } from '../../../common/dto/locale';
import { MaxCodePoints } from '../../../common/dto/max-code-points';
import { IsTimeZone } from '../../../common/dto/time-zone';
import { trim } from '../../../common/dto/trim';
import type { Locale } from '../../../common/locales';
import {
  IDLE_SIGN_OUT_MINUTES,
  IDLE_SIGN_OUT_SCOPES,
  type IdleSignOutScope,
  LICENCE_POLICIES,
  type LicencePolicy,
  ORGANIZATION_RAILS,
  type OrganizationRail,
  PAPER_SIZES,
  type PaperSize,
} from '../../../database/schema';
import { defineMessage, rule } from '../../../i18n/validation';

/**
 * What the organization prints and the rules it works under, each changed
 * on its own.
 */
export class UpdateOrganizationDto {
  /**
   * The organization's name (ADR-061), as at registration: 1 to 100
   * characters once trimmed, never null. Invoices and credit notes copy the
   * seller's name when issued (ADR-046), so renaming changes none already
   * issued.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(ORGANIZATION_NAME_MAX_LENGTH)
  name?: string;

  /**
   * GST/HST, VAT, ABN — as issued, never parsed. The formats differ by
   * country, and a pattern would refuse the next market first. Null or an
   * empty string clears it.
   */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(50)
  taxRegistrationNumber?: string | null;

  /**
   * What we do (ADR-091): one line in the organization's own words, up to
   * 200 characters once trimmed, counted as the column's check counts
   * them, which Home shows every member. Null or an empty string clears it.
   */
  @IsOptional()
  @trim()
  @IsString()
  // MaxLength for the API document's maxLength; MaxCodePoints, the same
  // refusal, for what the column's check counts.
  @MaxLength(200)
  @MaxCodePoints(200)
  whatWeDo?: string | null;

  /**
   * ISO 4217, what stock is valued in (ADR-048). Cannot be cleared, and
   * cannot change once stock is valued in it — the service refuses that.
   */
  @IsOptional()
  @trim()
  @IsString()
  @IsCurrencyCode()
  baseCurrency?: string;

  /** The sale list for customers with none (ADR-049). Null clears it. */
  @IsOptional()
  @IsUUID()
  defaultSalePriceListId?: string | null;

  /*
   * The licence policy at release (ADR-050). Optional, but never null:
   * every state has to have an answer, so "no policy" is not one. ValidateIf
   * rather than IsOptional, because IsOptional skips validation for null as
   * well, and a null would reach the NOT NULL column as a 500.
   */

  /** A licence whose issue date is still to come. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(LICENCE_POLICIES)
  licenceNotInForcePolicy?: LicencePolicy;

  /** A licence past its expiry date. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(LICENCE_POLICIES)
  licenceExpiredPolicy?: LicencePolicy;

  /** Whether a recipe with no licence is refused at release. */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  licenceRequired?: boolean;

  /**
   * Whether Ship needs a pick list (ADR-097, R14): while on, Ship refuses
   * a line the latest list printed from the place chosen does not cover.
   * Never null.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  shipNeedsPickList?: boolean;

  /**
   * Whether a second person checks each shipment (ADR-097, R16, S33a):
   * refused on while Ship needs a pick list is off, and turned off with
   * it in the same save. Never null.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  shipNeedsSecondCheck?: boolean;

  /**
   * Whether Ship back needs the supplier's return number (ADR-098, 10a):
   * while on, a return to a supplier with none is refused at Ship back.
   * Never null.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  shipBackNeedsSupplierReturnNumber?: boolean;

  /**
   * Whether a count sheet is submitted by someone who did not count it
   * (ADR-101, R19): while on, whoever counted a line on it is refused at
   * Submit. Never null.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  countSheetNeedsSecondPerson?: boolean;

  /**
   * The percent of its book a line's count may be off before it must be
   * counted again once to be submitted (ADR-101, R18): a string, "2" being
   * 2%, or null to ask for no recount.
   */
  @IsOptional()
  @IsString()
  @Matches(/^(\d{1,2}(\.\d{1,2})?|100(\.0{1,2})?)$/, {
    message: rule(
      defineMessage({
        id: 'validation.countSheetTolerance',
        defaultMessage:
          'Enter a tolerance from 0 to 100 percent, with up to 2 decimal places, or leave it empty.',
      }),
    ),
  })
  countSheetTolerancePercent?: string | null;

  /**
   * What documents print in for partners with no choice of their own
   * (ADR-054). Never null: every document needs a language.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsLocale()
  documentLanguage?: Locale;

  /**
   * A second language for a bilingual sheet, printed after the first. Null
   * makes documents one language again. Never the same as the first; the
   * service checks that against the stored one when only this is sent.
   */
  @IsOptional()
  @IsLocale()
  documentSecondLanguage?: Locale | null;

  /**
   * The languages every product must also be named in (ADR-054), checked
   * when an invoice in one of them is issued. Empty requires nothing; never
   * null, for the same reason.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsLocale({ each: true })
  requiredNameLanguages?: Locale[];

  /**
   * Branding (ADR-060). The accent as `#RRGGBB`, null for the default; the
   * service saves the nearest shade that passes the contrast check. The
   * logo is an uploaded logo file (ADR-059), null to remove it.
   */
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  accentColor?: string | null;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(ORGANIZATION_RAILS)
  rail?: OrganizationRail;

  @IsOptional()
  @IsUUID()
  logoFileId?: string | null;

  /**
   * The square logo (ADR-060, amended): an uploaded square logo file, null
   * to remove it.
   */
  @IsOptional()
  @IsUUID()
  squareLogoFileId?: string | null;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsBoolean()
  logoOnDocuments?: boolean;

  /**
   * The paper every document is drawn on (ADR-071): Letter or A4, or null
   * for automatic, from the registered address's country.
   */
  @IsOptional()
  @IsIn(PAPER_SIZES)
  paperSize?: PaperSize | null;

  /**
   * The organization's time zone (ADR-072), an IANA name such as
   * `America/Vancouver`, never an offset. Never null: every organization
   * has one, UTC until set.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsTimeZone()
  timeZone?: string;

  /**
   * When a lot counts as expiring (ADR-060), each 1 to 365 days; critical
   * fewer than warning, checked against the stored one when only one is
   * sent.
   */
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(365)
  expiryWarningDays?: number;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(365)
  expiryCriticalDays?: number;

  /**
   * Sign out after inactivity (ADR-065): 15, 30, 60 or 240 minutes, or null
   * for Off; and whom it applies to.
   */
  @IsOptional()
  @IsIn(IDLE_SIGN_OUT_MINUTES)
  idleSignOutMinutes?: number | null;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(IDLE_SIGN_OUT_SCOPES)
  idleSignOutScope?: IdleSignOutScope;
}
