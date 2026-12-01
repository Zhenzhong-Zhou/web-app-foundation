import { createHash } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { reportFault } from '../../common/faults/tracker';
import { VERSION } from '../../common/version';
import type { Env } from '../../config/env';

/** The service asked, Have I Been Pwned's Pwned Passwords (ADR-096). */
export const PWNED_PASSWORDS_HOST = 'api.pwnedpasswords.com';

/** How long the lookup waits before the password passes unchecked (R4). */
export const LEAK_LOOKUP_WAIT_MS = 2000;

/** The application, named to the service as it asks (C4). */
export const LEAK_LOOKUP_USER_AGENT = `web-app-foundation/${VERSION}`;

const HOUR = 60 * 60 * 1000;

/**
 * Whether a password has appeared in a known leak: yes, no, or not known,
 * when the lookup is off, fails, runs out of time or answers anything but
 * 200.
 */
export type LeakAnswer = 'yes' | 'no' | 'unknown';

/**
 * Asks Have I Been Pwned's Pwned Passwords whether a password has appeared
 * in a known leak (ADR-096, R1, R3 to R5). Only the first five characters
 * of the password's SHA-1 leave the server, padding is asked for, and the
 * rest of the hash is compared here. A row whose count is 0 is padding and
 * matches nothing; any other match is yes.
 *
 * Not known lets the password through, the obvious list having been
 * applied already (1a): each failure is a warning in the log, and a report
 * to the error tracker at most once an hour for this running server (C1),
 * saying what failed and nothing of the password. The password, its hash
 * and the five characters sent are never logged.
 *
 * PASSWORD_LEAK_CHECK=off answers not known and sends nothing. Every server
 * test replaces this service with a stand-in (test/utils/leak-lookup.ts),
 * and the seeds run with it off (config/leak-check-off.ts).
 */
@Injectable()
export class PasswordLeakService {
  private readonly logger = new Logger(PasswordLeakService.name);
  private readonly on: boolean;
  /** When the tracker was last told of a failure, by the clock. */
  private reportedAt = Number.NEGATIVE_INFINITY;

  constructor(config: ConfigService<Env, true>) {
    this.on = config.get('PASSWORD_LEAK_CHECK', { infer: true }) === 'hibp';
  }

  /** What main.ts logs once at start (C5): on, with the host, or off. */
  startLine(): string {
    return this.on
      ? `Password leak check on: asks ${PWNED_PASSWORDS_HOST}`
      : 'Password leak check off: PASSWORD_LEAK_CHECK is off';
  }

  /** Whether the password has appeared in a known leak. Never throws. */
  async leaked(password: string): Promise<LeakAnswer> {
    if (!this.on) return 'unknown';

    // SHA-1 because it is the service's own format for its ranges, never
    // how a password is kept: that stays argon2id (password.service.ts).
    const hash = createHash('sha1')
      .update(password, 'utf8')
      .digest('hex')
      .toUpperCase();
    const prefix = hash.slice(0, 5);
    const rest = hash.slice(5);

    let body: string;
    try {
      const response = await fetch(
        `https://${PWNED_PASSWORDS_HOST}/range/${prefix}`,
        {
          headers: {
            'Add-Padding': 'true',
            'User-Agent': LEAK_LOOKUP_USER_AGENT,
          },
          signal: AbortSignal.timeout(LEAK_LOOKUP_WAIT_MS),
        },
      );
      if (response.status !== 200) {
        await response.body?.cancel();
        return this.failed(`it answered ${response.status}`);
      }
      body = await response.text();
    } catch (error) {
      return this.failed(reasonOf(error));
    }

    for (const row of body.split('\n')) {
      const [suffix, count] = row.trim().split(':');
      if (suffix === rest && Number(count) > 0) return 'yes';
    }
    return 'no';
  }

  /**
   * Not known, said in the log each time and to the tracker at most once
   * an hour: the reason is the service's, never the request's address,
   * which holds the five characters.
   */
  private failed(reason: string): LeakAnswer {
    this.logger.warn(
      `The password leak lookup failed, ${reason}: the password was checked against the obvious list alone`,
    );
    const now = Date.now();
    if (now - this.reportedAt >= HOUR) {
      this.reportedAt = now;
      reportFault(new Error(`The password leak lookup failed, ${reason}`), {
        failed: 'the password leak lookup',
      });
    }
    return 'unknown';
  }
}

/**
 * Why a request failed, in a few words: its wait run out, or the network's
 * code, such as ENOTFOUND. Never the error's message, which may carry the
 * address asked.
 */
function reasonOf(error: unknown): string {
  if ((error as { name?: unknown } | null)?.name === 'TimeoutError') {
    return `no answer within ${LEAK_LOOKUP_WAIT_MS / 1000} seconds`;
  }
  const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return typeof code === 'string' && /^[A-Z_]{1,40}$/.test(code)
    ? `the request failed with ${code}`
    : 'the request failed';
}
