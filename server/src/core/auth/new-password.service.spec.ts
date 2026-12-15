import { BadRequestException } from '@nestjs/common';

import { StandInLeakLookup } from '../../../test/utils/leak-lookup';
import type { Database } from '../../database/database.module';
import type { MailBrand } from '../../shared/mail/mail-brand';
import { NewPasswordService } from './new-password.service';
import type { PasswordService } from './password.service';
import type { PasswordLeakService } from './password-leak.service';
import type { SessionService } from './session.service';

const ADA = {
  email: 'ada.lovelace@example.com',
  name: 'Ada Lovelace',
  organizationName: 'Northside Tools',
};

/** A passphrase on neither list. */
const GOOD = 'a lantern by the quiet harbour';

/** Ada's password now, which a change or a reset must not set again. */
const CURRENT = 'the kettle sings at seven';

/** A stand-in hash: the password, marked, so verify compares the two. */
const hashOf = (password: string) => `hashed:${password}`;

/**
 * The check with a stand-in lookup and the product named Panivo. Its
 * database holds Ada alone, with CURRENT as her password and no
 * organization.
 */
function checkWith(
  lookup: StandInLeakLookup,
  productName: string | null = 'Panivo',
): NewPasswordService {
  const rows = [
    { email: ADA.email, name: ADA.name, passwordHash: hashOf(CURRENT) },
  ];
  return new NewPasswordService(
    {
      select: () => ({ from: () => ({ where: () => Promise.resolve(rows) }) }),
    } as unknown as Database,
    lookup as unknown as PasswordLeakService,
    { name: productName } as MailBrand,
    {
      firstOrganizationOf: () => Promise.resolve(null),
    } as unknown as SessionService,
    {
      verify: (hash: string, password: string) =>
        Promise.resolve(hash === hashOf(password)),
    } as PasswordService,
  );
}

/** What a refusal carries: its message's id and its code. */
async function refusalOf(
  attempt: Promise<void> | (() => void),
): Promise<{ messageId?: string; code?: string } | null> {
  try {
    await (typeof attempt === 'function' ? attempt() : attempt);
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    const { messageId, code } = (
      error as BadRequestException
    ).getResponse() as {
      messageId?: string;
      code?: string;
    };
    return { messageId, code };
  }
}

/**
 * The check every new password meets (ADR-096, R1, R2, R4, R6): the
 * obvious list with no network, then the leak lookup, each refusal a 400
 * saying why, with one code. No password is written into a test's name.
 */
describe('NewPasswordService', () => {
  const lookup = new StandInLeakLookup();
  beforeEach(() => lookup.reset());

  it('refuses an obvious password as too easy to guess, never asking the lookup', async () => {
    for (const password of [
      '123456789101112',
      'Ada Lovelace',
      'ada.lovelace2026!',
      'northside tools',
      'Panivo2026!!!!!!',
    ]) {
      expect(await refusalOf(checkWith(lookup).check(password, ADA))).toEqual({
        messageId: 'auth.password.obvious',
        code: 'password_refused',
      });
    }
    expect(lookup.asked).toEqual([]);
  });

  it('reads the product’s name from MAIL_FROM’s, and none when it has none', async () => {
    expect(await refusalOf(checkWith(lookup).check('panivo', {}))).toEqual({
      messageId: 'auth.password.obvious',
      code: 'password_refused',
    });

    const unnamed = checkWith(lookup, null);
    expect(await refusalOf(unnamed.check('panivo-panivo-x', {}))).toBeNull();
  });

  it('accepts a passphrase holding a name, as the whole password is compared', async () => {
    expect(
      await refusalOf(
        checkWith(lookup).check('northside tools sells green kettles', ADA),
      ),
    ).toBeNull();
    expect(lookup.asked).toEqual(['northside tools sells green kettles']);
  });

  it('refuses a password the lookup says has leaked', async () => {
    lookup.answer = 'yes';
    expect(await refusalOf(checkWith(lookup).check(GOOD, ADA))).toEqual({
      messageId: 'auth.password.leaked',
      code: 'password_refused',
    });
    expect(lookup.asked).toEqual([GOOD]);
  });

  it('lets a password through when the lookup does not know (R4)', async () => {
    lookup.answer = 'unknown';
    expect(await refusalOf(checkWith(lookup).check(GOOD, ADA))).toBeNull();
    lookup.answer = 'no';
    expect(await refusalOf(checkWith(lookup).check(GOOD, ADA))).toBeNull();
  });

  // A change (AccountService) and a reset (AuthService) both call
  // checkFor, which new-password-routes.spec.ts holds them to (#904).
  it('refuses the current password for a change or a reset, never asking the lookup', async () => {
    expect(await refusalOf(checkWith(lookup).checkFor('ada', CURRENT))).toEqual(
      { messageId: 'auth.password.sameAsCurrent', code: 'password_refused' },
    );
    expect(lookup.asked).toEqual([]);

    expect(await refusalOf(checkWith(lookup).checkFor('ada', GOOD))).toBeNull();
    expect(lookup.asked).toEqual([GOOD]);
  });

  it('checks the obvious list before the current password', async () => {
    expect(
      await refusalOf(checkWith(lookup).checkFor('ada', 'Ada Lovelace')),
    ).toEqual({ messageId: 'auth.password.obvious', code: 'password_refused' });
  });

  it('checks the obvious list alone for the demo seed’s colleagues, never the lookup', async () => {
    lookup.answer = 'yes';
    expect(
      await refusalOf(() =>
        checkWith(lookup).checkObvious('123456789101112', ADA),
      ),
    ).toEqual({ messageId: 'auth.password.obvious', code: 'password_refused' });
    expect(
      await refusalOf(() => checkWith(lookup).checkObvious(GOOD, ADA)),
    ).toBeNull();
    expect(lookup.asked).toEqual([]);
  });
});
