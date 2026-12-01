import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import type { Database } from '../../database/database.module';
import { UNSAFE_GLOBAL_DB } from '../../database/database.tokens';
import { memberships, organizations, users } from '../../database/schema';
import { t } from '../../i18n/translate';
import { MailBrand } from '../../shared/mail/mail-brand';
import { type KnownNames, obviousKind } from './obvious-password';
import { PasswordLeakService } from './password-leak.service';

/** What is known of the person, the product's name aside, which is ours. */
export type KnownOfPerson = Omit<KnownNames, 'productName'>;

/**
 * The refusal of a new password, one sentence for each reason, each saying
 * to choose a different one rather than change this one a little, and one
 * code, so each form marks its password field (ADR-096, R6). Nothing of
 * the password is in it.
 */
function refused(reason: 'leaked' | 'obvious'): BadRequestException {
  return new BadRequestException(
    withCode(
      reason === 'leaked'
        ? t({
            id: 'auth.password.leaked',
            defaultMessage:
              'This password has appeared in a known data leak. Choose a different one rather than changing this one a little.',
          })
        : t({
            id: 'auth.password.obvious',
            defaultMessage:
              'This password is too easy to guess. Choose a different one rather than changing this one a little.',
          }),
      ERROR_CODES.passwordRefused,
    ),
  );
}

/**
 * The check every new password meets, on the five routes that set one:
 * registration, a reset, a change on Your account, and the two
 * invitations accepted (ADR-096). Each calls `check` once, in this order:
 * the DTO's length; the link, or the session and the current password,
 * known good; then `check`; then the hash and the write. So a password
 * refused uses nothing up, and a request with a bad link never asks the
 * lookup (R9). `src/core/auth/new-password-routes.spec.ts` holds each
 * route to it.
 *
 * Nothing of the password is logged here, and the refusal names only the
 * reason.
 */
@Injectable()
export class NewPasswordService {
  constructor(
    @Inject(UNSAFE_GLOBAL_DB) private readonly db: Database,
    private readonly leaks: PasswordLeakService,
    private readonly brand: MailBrand,
  ) {}

  /**
   * Refuses a password on the obvious list, then one the leak lookup says
   * has leaked. A lookup that is off, fails or runs out of time lets the
   * password through, the obvious list having been applied (R4).
   */
  async check(password: string, known: KnownOfPerson): Promise<void> {
    this.checkObvious(password, known);
    if ((await this.leaks.leaked(password)) === 'yes') throw refused('leaked');
  }

  /**
   * The obvious list alone, with no network: for the demo seed's
   * colleagues (UsersService.create), whose password is known on purpose
   * and never asks the lookup.
   */
  checkObvious(password: string, known: KnownOfPerson): void {
    if (obviousKind(password, { ...known, productName: this.brand.name })) {
      throw refused('obvious');
    }
  }

  /**
   * An account's address, name and organization's name, for a route that
   * holds only its id: a reset, a change. Its first organization, as
   * sign-in takes, since an account belongs to one for now (ADR-077).
   */
  async knownOf(userId: string): Promise<KnownOfPerson> {
    const [row] = await this.db
      .select({
        email: users.email,
        name: users.name,
        organizationName: organizations.name,
      })
      .from(users)
      .leftJoin(memberships, eq(memberships.userId, users.id))
      .leftJoin(organizations, eq(organizations.id, memberships.organizationId))
      .where(eq(users.id, userId))
      .orderBy(asc(memberships.id))
      .limit(1);

    return row ?? {};
  }
}
