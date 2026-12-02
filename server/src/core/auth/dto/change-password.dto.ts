import { IsString, MaxLength } from 'class-validator';

import { PASSWORD_MAX_LENGTH } from '../../../common/dto/account-rules';
import { IsLongEnoughPassword } from '../../../common/dto/password-length';

export class ChangePasswordDto {
  // No MinLength, for the same reason login.dto.ts has none: a 400 for "too
  // short" answers a question about the stored password before anything is
  // verified.
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @IsString()
  @IsLongEnoughPassword()
  @MaxLength(PASSWORD_MAX_LENGTH)
  newPassword!: string;
}
