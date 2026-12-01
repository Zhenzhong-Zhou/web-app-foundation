import type { BadRequestException } from '@nestjs/common';

import { ChangePasswordDto } from '../../core/auth/dto/change-password.dto';
import { RegisterDto } from '../../core/auth/dto/register.dto';
import { ResetPasswordDto } from '../../core/auth/dto/reset-password.dto';
import { AcceptInvitationDto } from '../../core/invitations/dto/accept-invitation.dto';
import { CreateUserDto } from '../../core/users/dto/create-user.dto';
import { type Translatable, translate } from '../../i18n/translate';
import { TranslatingValidationPipe } from '../../i18n/validation';
import { PASSWORD_MIN_LENGTH } from './account-rules';
import { PASSWORD_TOO_SHORT } from './password-length';

const PIPE = new TranslatingValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

/** 14 code points, 16 in UTF-16: the battery is outside the basic plane. */
const FOURTEEN = 'horse🐎battery🔋';
/** 15 code points, which class-validator's MinLength counts as 14: "✔️". */
const FIFTEEN = 'horse✔️battery🔋';

/** Each DTO that takes a new password, with the rest of a good body. */
const BODIES = [
  {
    dto: RegisterDto,
    field: 'password',
    rest: { email: 'ada@example.com', name: 'Ada', organizationName: 'Ada Co' },
  },
  { dto: ResetPasswordDto, field: 'password', rest: { token: 't'.repeat(43) } },
  {
    dto: ChangePasswordDto,
    field: 'newPassword',
    rest: { currentPassword: 'whatever-it-was' },
  },
  {
    dto: AcceptInvitationDto,
    field: 'password',
    rest: { token: 't'.repeat(43) },
  },
  {
    dto: CreateUserDto,
    field: 'password',
    rest: {
      email: 'ada@example.com',
      name: 'Ada',
      roleId: '0b9b9b4e-8f4e-4d8b-9c7a-2f1f2f1f2f1f',
    },
  },
];

async function messagesFor(
  dto: (typeof BODIES)[number],
  password: string,
): Promise<Translatable[]> {
  try {
    await PIPE.transform(
      { ...dto.rest, [dto.field]: password },
      { type: 'body', metatype: dto.dto },
    );
    return [];
  } catch (error) {
    const body = (error as BadRequestException).getResponse() as {
      messages: Translatable[];
    };
    return body.messages;
  }
}

/**
 * A new password's least length, one for each code point (ADR-096, R7), on
 * the five DTOs that take one; a tab that still checks 12 is refused with
 * a sentence in its reader's language, never a field's path.
 */
describe('IsLongEnoughPassword', () => {
  it('counts the test passwords as the comment says', () => {
    expect([...FOURTEEN]).toHaveLength(PASSWORD_MIN_LENGTH - 1);
    expect(FOURTEEN.length).toBeGreaterThan(PASSWORD_MIN_LENGTH);
    expect([...FIFTEEN]).toHaveLength(PASSWORD_MIN_LENGTH);
  });

  it('refuses 14 characters on each DTO, with the sentence alone', async () => {
    for (const dto of BODIES) {
      const messages = await messagesFor(dto, FOURTEEN);
      expect(messages).toEqual([
        {
          message: PASSWORD_TOO_SHORT.defaultMessage,
          messageId: PASSWORD_TOO_SHORT.id,
        },
      ]);
    }
  });

  it('takes 15 on each DTO, a variation selector counted as one', async () => {
    for (const dto of BODIES) {
      expect(await messagesFor(dto, FIFTEEN)).toEqual([]);
    }
  });

  it('says the least length in each language', () => {
    const sentence = {
      message: PASSWORD_TOO_SHORT.defaultMessage,
      messageId: PASSWORD_TOO_SHORT.id,
    };
    const said = (['en', 'fr-CA', 'zh-Hans'] as const).map((language) =>
      translate(sentence, language),
    );

    expect(new Set(said).size).toBe(3);
    for (const words of said) {
      expect(words).toContain(String(PASSWORD_MIN_LENGTH));
    }
  });
});
