import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import type { Database } from '../../database/database.module';
import { UNSAFE_GLOBAL_DB } from '../../database/database.tokens';
import { organizations, users } from '../../database/schema';
import { t } from '../../i18n/translate';
import { MailBrand } from '../../shared/mail/mail-brand';
import { type KnownNames, obviousKind } from './obvious-password';
import { PasswordService } from './password.service';
import { PasswordLeakService } from './password-leak.service';
import { SessionService } from './session.service';

/** What is known of the person, the product's name aside, which is ours. */
export type KnownOfPerson = Omit<KnownNames, 'productName'>;

/** Each refusal's sentence, each saying to choose a different one. */
const REFUSALS = {
  leaked: () =>
    t({
      id: 'auth.password.leaked',
      defaultMessage:
        'This password has appeared in a known data leak. Choose a different one rather than changing this one a little.',
    }),
  obvious: () =>
    t({
      id: 'auth.password.obvious',
      defaultMessage:
        'This password is too easy to guess. Choose a different one rather than changing this one a little.',
    }),
  // A change or a reset that keeps the password leaves the account where
  // it was (#904).
  current: () =>
    t({
      id: 'auth.password.sameAsCurrent',
      defaultMessage:
        'This is the password you use now. Choose a different one.',
    }),
};

/**
 * The refusal of a new password, one sentence for each reason, and one
 * code, so each form marks its password field (ADR-096, R6). Nothing of
 * the password is in it.
 */
function refused(reason: keyof typeof REFUSALS): BadRequestException {
  return new BadRequestException(
    withCode(REFUSALS[reason](), ERROR_CODES.passwordRefused),
  );
}

/**
 * The check every new password meets, on the five routes that set one:
 * registration, a reset, a change on Your account, and the two
 * invitations accepted (ADR-096). Each calls `check`, or `checkFor` where
 * it holds only the account's id, once, in this order:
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
    private readonly sessions: SessionService,
    private readonly passwords: PasswordService,
  ) {}

  /**
   * Refuses a password on the obvious list, then one the leak lookup says
   * has leaked. A lookup that is off, fails or runs out of time lets the
   * password through, the obvious list having been applied (R4).
   */
  async check(password: string, known: KnownOfPerson): Promise<void> {
    this.checkObvious(password, known);
    await this.checkLeaked(password);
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
   * `check`, for a route that holds only the account's id: a reset, a
   * change. Between the two, the account's current password is refused
   * (#904), so a password refused for it is never sent to the lookup.
   */
  async checkFor(userId: string, password: string): Promise<void> {
    const { passwordHash, ...known } = await this.knownOf(userId);
    this.checkObvious(password, known);
    if (passwordHash && (await this.passwords.verify(passwordHash, password))) {
      throw refused('current');
    }
    await this.checkLeaked(password);
  }

  private async checkLeaked(password: string): Promise<void> {
    if ((await this.leaks.leaked(password)) === 'yes') throw refused('leaked');
  }

  /**
   * An account's address, name, password's hash and organization's name.
   * Its first
   * organization, as sign-in takes it (ADR-004), since an account belongs
   * to one for now (ADR-077).
   */
  private async knownOf(
    userId: string,
  ): Promise<KnownOfPerson & { passwordHash?: string | null }> {
    const [organizationId, [person]] = await Promise.all([
      this.sessions.firstOrganizationOf(userId),
      this.db
        .select({
          email: users.email,
          name: users.name,
          passwordHash: users.passwordHash,
        })
        .from(users)
        .where(eq(users.id, userId)),
    ]);
    if (organizationId === null) return person ?? {};

    const [organization] = await this.db
      .select({ organizationName: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    return { ...person, ...organization };
  }
}
