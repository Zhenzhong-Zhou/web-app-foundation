import { BadRequestException } from '@nestjs/common';

import { StandInLeakLookup } from '../../../test/utils/leak-lookup';
import type { Database } from '../../database/database.module';
import type { MailBrand } from '../../shared/mail/mail-brand';
import { NewPasswordService } from './new-password.service';
import type { PasswordLeakService } from './password-leak.service';
import type { SessionService } from './session.service';

const ADA = {
  email: 'ada.lovelace@example.com',
  name: 'Ada Lovelace',
  organizationName: 'Northside Tools',
};

/** A passphrase on neither list. */
const GOOD = 'a lantern by the quiet harbour';

/** The check with a stand-in lookup and the product named Panivo. */
function checkWith(
  lookup: StandInLeakLookup,
  productName: string | null = 'Panivo',
): NewPasswordService {
  return new NewPasswordService(
    {} as Database,
    lookup as unknown as PasswordLeakService,
    { name: productName } as MailBrand,
    {} as SessionService,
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
