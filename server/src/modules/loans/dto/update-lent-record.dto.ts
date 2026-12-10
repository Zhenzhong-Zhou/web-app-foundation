import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { IsCalendarDay } from '../../../common/dto/calendar-day';
import { trim } from '../../../common/dto/trim';
import { LENT_PURPOSES, type LentPurpose } from '../../../database/schema';
import { LentRecordLineDto } from './raise-lent-record.dto';

/**
 * A lent record changed while it is to hand over (ADR-099, R2): each field
 * sent replaces what it has, an empty text clearing it, and lines sent
 * replace every line, held to the same rules as when raised.
 */
export class UpdateLentRecordDto {
  /**
   * Another holder: a partner, or null for our own people, then with
   * `whoAndWhere`. Left out, the holder stays.
   */
  @IsOptional()
  @IsUUID()
  partnerId?: string | null;

  /** Our own people's words, with no partner holding the goods. */
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  whoAndWhere?: string;

  @IsOptional()
  @IsIn(LENT_PURPOSES)
  purpose?: LentPurpose;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  contact?: string;

  /** YYYY-MM-DD: a day changed must be today or later. */
  @IsOptional()
  @IsCalendarDay()
  expectedBack?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  theirReference?: string;

  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => LentRecordLineDto)
  lines?: LentRecordLineDto[];

  /**
   * The place asked for (S30a): another of the organization's own places,
   * or null to remove it. Left out, it stays.
   */
  @IsOptional()
  @IsUUID()
  askedLocationId?: string | null;
}
