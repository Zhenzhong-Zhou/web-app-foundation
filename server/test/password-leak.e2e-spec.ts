import type { INestApplication } from '@nestjs/common';

import { PasswordLeakService } from '../src/core/auth/password-leak.service';
import { createTestApp } from './utils/create-test-app';
import { leakLookupOf, StandInLeakLookup } from './utils/leak-lookup';

/**
 * No server test asks the password leak lookup (ADR-096, R5): createTestApp
 * puts a stand-in in its place, the one every service that asks is given,
 * and a test tells it what to answer and reads what it was asked.
 */
describe('The password leak lookup in the server tests (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('is a stand-in, which answers as told and keeps what it was asked', async () => {
    const lookup = leakLookupOf(app);

    expect(app.get(PasswordLeakService)).toBeInstanceOf(StandInLeakLookup);
    expect(await lookup.leaked('a lantern by the quiet harbour')).toBe('no');
    lookup.answer = 'yes';
    expect(await lookup.leaked('a kettle on the morning stove')).toBe('yes');
    lookup.answer = 'unknown';
    expect(await lookup.leaked('a heron over the still water')).toBe('unknown');
    expect(lookup.asked).toEqual([
      'a lantern by the quiet harbour',
      'a kettle on the morning stove',
      'a heron over the still water',
    ]);

    lookup.reset();
    expect(lookup.answer).toBe('no');
    expect(lookup.asked).toEqual([]);
  });
});
