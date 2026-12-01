import type { INestApplication } from '@nestjs/common';

import {
  type LeakAnswer,
  PasswordLeakService,
} from '../../src/core/auth/password-leak.service';

/**
 * The password leak lookup every server test runs with (ADR-096): it never
 * calls out. It answers no until a test tells it otherwise, and keeps each
 * password it was asked, so a test can say it was never asked. Its state
 * lasts as long as the app does: a suite that sets an answer resets it.
 */
export class StandInLeakLookup implements Pick<
  PasswordLeakService,
  'leaked' | 'startLine'
> {
  /** What the next lookups answer. */
  answer: LeakAnswer = 'no';
  /** Each password asked, in order. */
  readonly asked: string[] = [];

  leaked(password: string): Promise<LeakAnswer> {
    this.asked.push(password);
    return Promise.resolve(this.answer);
  }

  startLine(): string {
    return 'Password leak check: a stand-in, for the tests';
  }

  /** Answers no again, and forgets what it was asked. */
  reset(): void {
    this.answer = 'no';
    this.asked.length = 0;
  }
}

/** The stand-in createTestApp put in the lookup's place. */
export function leakLookupOf(app: INestApplication): StandInLeakLookup {
  const lookup = app.get<unknown>(PasswordLeakService, { strict: false });
  if (!(lookup instanceof StandInLeakLookup)) {
    throw new Error('The app was not made by createTestApp');
  }
  return lookup;
}
