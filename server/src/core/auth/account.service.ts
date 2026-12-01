import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { UAParser } from 'ua-parser-js';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import type { Database } from '../../database/database.module';
import { UNSAFE_GLOBAL_DB } from '../../database/database.tokens';
import { users } from '../../database/schema';
import { t } from '../../i18n/translate';
import { AccountEventService } from './account-event.service';
import { AuthTokenService } from './auth-token.service';
import type { AccountEvent } from './dto/account-event-response.dto';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';
import { NewPasswordService } from './new-password.service';
import { PasswordService } from './password.service';
import type { RequestContext } from './request-context';
import { SessionService } from './session.service';

export interface SessionSummary {
  id: string;
  issuedAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  ip: string | null;
  /** "Chrome", "Safari" — null when the agent was absent or unrecognised. */
  browser: string | null;
  /** "macOS", "Windows", "iOS". */
  os: string | null;
  /** The session making this request. The UI disables revoking it. */
  current: boolean;
}

/**
 * Self-service account actions.
 *
 * Lives in core/auth rather than core/users because these are about the
 * global identity, not about membership of an organization — every route is
 * @AllowNoOrganization. That also keeps ADR-016's UNSAFE_GLOBAL_DB exemption
 * list closed: users and sessions carry no organization_id, so TenantDb has
 * nothing to scope by.
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @Inject(UNSAFE_GLOBAL_DB) private readonly db: Database,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly tokens: AuthTokenService,
    private readonly events: AccountEventService,
    private readonly newPassword: NewPasswordService,
  ) {}

  /**
   * Name, language, or both. A field left out is left alone; nothing at all
   * is a 204 that writes nothing and records nothing, as the organization's
   * settings are.
   */
  async updateProfile(
    context: RequestContext,
    input: UpdateProfileDto,
  ): Promise<void> {
    const changes = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      // Null is a choice too: back to following the browser (ADR-054).
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
    };

    if (Object.keys(changes).length === 0) return;

    await this.db
      .update(users)
      .set(changes)
      .where(eq(users.id, context.userId));

    await this.events.record(context.userId, 'account.profile_updated', {
      ip: context.ip,
      userAgent: context.userAgent,
    });

    this.logger.log(`Profile updated for ${context.userId}`);
  }

  /**
   * The person's current password, asked again by what a stolen session
   * must not do alone: changing the password, deleting the account
   * (ADR-069). Throws when it is not theirs.
   */
  async confirmPassword(userId: string, password: string): Promise<void> {
    const [user] = await this.db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId));

    // password_hash is nullable — an account bootstrapped without one, or an
    // anonymised row (ADR-012). Neither can prove knowledge of a current
    // password, so neither may confirm with one; reset is the path.
    if (!user?.passwordHash) {
      throw new BadRequestException(
        t({
          id: 'account.password.noneSet',
          defaultMessage:
            'This account has no password set. Use the reset link instead.',
        }),
      );
    }

    // Says what is wrong and to try again. The code lets the screen mark
    // the field the password was typed in, and offer the way on for one
    // forgotten, in its own words for its own links (#120).
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException(
        withCode(
          t({
            id: 'account.password.wrong',
            defaultMessage:
              'That password is not correct. Check it and try again.',
          }),
          ERROR_CODES.passwordIncorrect,
        ),
      );
    }
  }

  /**
   * Requires the current password even though the caller is authenticated.
   *
   * Without it a stolen session converts into a permanent takeover: the
   * attacker sets a password of their own and the owner is locked out. The
   * session proves "someone is using this browser"; the password proves
   * "someone knows the secret".
   *
   * Unlike reset, this keeps the calling session alive — the user initiating
   * the change is not the one presumed compromised (ADR-011).
   */
  async changePassword(
    context: RequestContext,
    dto: ChangePasswordDto,
  ): Promise<number> {
    await this.confirmPassword(context.userId, dto.currentPassword);
    // Only once the current password is known good, so a stolen session
    // never asks the leak lookup (ADR-096, C4).
    await this.newPassword.check(
      dto.newPassword,
      await this.newPassword.knownOf(context.userId),
    );

    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.db
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, context.userId));

    // An attacker who requested a reset link earlier still holds a live way
    // in until this runs.
    await this.tokens.invalidateOutstanding(context.userId, 'password_reset');

    // Every other device out, this one stays. ADR-011's binding rule, and it
    // is the whole point: a password change that leaves an attacker's session
    // running has not recovered anything.
    const revoked = await this.sessions.revokeAllForUser(
      context.userId,
      context.sessionId,
    );

    await this.events.record(context.userId, 'account.password_changed', {
      ip: context.ip,
      userAgent: context.userAgent,
      language: context.language,
    });

    this.logger.log(
      `Password changed for ${context.userId}; ${revoked} sessions revoked`,
    );

    return revoked;
  }

  /**
   * The raw user agent is never returned.
   *
   * Parsed here rather than in the client for two reasons: the string is
   * fingerprinting data with no legitimate client-side use, and the same
   * parsing will be wanted server-side the day a "new sign-in" email exists.
   *
   * No geolocation on `ip`, deliberately. It costs either a third-party call
   * per render or a MaxMind database to ship and keep current, and it is
   * wrong often enough — VPNs, mobile carriers — to raise false alarms on the
   * one screen whose job is spotting something unfamiliar. The address itself
   * is honest; the user can look it up if they care.
   */
  async listSessions(context: RequestContext): Promise<SessionSummary[]> {
    const rows = await this.sessions.listForUser(context.userId);

    return (
      rows
        .map(({ userAgent, ...row }) => {
          const parsed = new UAParser(userAgent ?? '').getResult();

          return {
            ...row,
            browser: parsed.browser.name ?? null,
            os: parsed.os.name ?? null,
            // Marked rather than filtered: the user needs to see the device
            // they are on, and needs to be stopped from cutting themselves off
            // with it.
            current: row.id === context.sessionId,
          };
        })
        // Newest activity first: someone scanning for a session they do not
        // recognise reads top-down.
        .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime())
    );
  }

  /**
   * Recent account activity, for the sessions page.
   *
   * Through this service rather than the controller reaching for
   * AccountEventService directly: the controller has one dependency and every
   * other route goes through here.
   */
  async listEvents(context: RequestContext): Promise<AccountEvent[]> {
    return this.events.listForUser(context.userId);
  }

  /**
   * Returns false when the row does not exist or belongs to someone else —
   * the caller cannot tell which, and should not.
   */
  async revokeSession(
    context: RequestContext,
    sessionId: string,
  ): Promise<boolean> {
    // Revoking your own current session through here would delete the row
    // while leaving a live cookie pointing at nothing. Logout exists for
    // that, and it clears the cookie in the right order.
    if (sessionId === context.sessionId) {
      throw new BadRequestException(
        t({
          id: 'account.sessions.useSignOut',
          defaultMessage: 'Use sign out to end the current session.',
        }),
      );
    }

    const revoked = await this.sessions.revokeOwned(sessionId, context.userId);

    if (revoked) {
      await this.events.record(context.userId, 'session.revoked', {
        ip: context.ip,
        userAgent: context.userAgent,
      });

      this.logger.log(`Session ${sessionId} revoked by its owner`);
    }

    return revoked;
  }
}
