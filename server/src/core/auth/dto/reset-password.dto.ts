import { IsString, MaxLength, MinLength } from 'class-validator';

import { PASSWORD_MAX_LENGTH } from '../../../common/dto/account-rules';
import { IsLongEnoughPassword } from '../../../common/dto/password-length';

export class ResetPasswordDto {
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;

  // The same rule as every new password (account-rules.ts). A password set
  // by recovery is not a lesser password.
  @IsString()
  @IsLongEnoughPassword()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}
