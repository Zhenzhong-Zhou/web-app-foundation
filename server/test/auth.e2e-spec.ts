import type { INestApplication } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { SUPPORTED_LOCALES } from '../src/common/locales';
import { PasswordService } from '../src/core/auth/password.service';
import { ALL_PERMISSIONS } from '../src/core/authorization/permissions';
import * as provisioning from '../src/core/organizations/provision-organization';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  authTokens,
  memberships,
  organizations,
  sessions,
  users,
} from '../src/database/schema';
import {
  MAIL_MARK_CHECK,
  MailBrand,
  type MarkCheck,
} from '../src/shared/mail/mail-brand';
import { body, createE2eApp, PASSWORD } from './utils/fixtures';
import { leakLookupOf } from './utils/leak-lookup';
import {
  expectBlocksInOrder,
  expectMailBrand,
  mailBrandOf,
} from './utils/mail-brand';
import { expectPasswordRefused } from './utils/password-refused';
import { RecordingMailService } from './utils/recording-mail';
import { RecordingTracker } from './utils/recording-tracker';
import { authedAgent } from './utils/request';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';

/**
 * The claims step 3 rests on that a black-box HTTP check cannot make, because
 * each one is about a row rather than a status code.
 */
describe('Auth (e2e)', () => {
  let app: INestApplication;
  let db: Database;
  let mail: RecordingMailService;

  const EMAIL = 'e2e@example.com';

  const registration = {
    email: EMAIL,
    password: PASSWORD,
    name: 'E2E',
    organizationName: 'E2E Co',
  };

  beforeAll(async () => {
    mail = new RecordingMailService();

    // Registration is limited to 5/minute and both suites register on every
    // test. The limit keeps its own coverage in rate-limits.e2e-spec.ts.
    app = await createE2eApp(mail);
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    mail.reset();
    leakLookupOf(app).reset();
  });

  describe('registration', () => {
    it('creates user, organization, and Owner membership together', async () => {
      await authedAgent(app)
        .post('/v1/auth/register')
        .send(registration)
        .expect(201);

      const [session] = await db.select().from(sessions);

      expect(await db.select().from(users)).toHaveLength(1);
      expect(await db.select().from(organizations)).toHaveLength(1);
      expect(await db.select().from(memberships)).toHaveLength(1);
      // The org is on the session, so the very next request is already scoped.
      expect(session.currentOrgId).not.toBeNull();
    });

    it('leaves no user without a membership', async () => {
      await authedAgent(app)
        .post('/v1/auth/register')
        .send(registration)
        .expect(201);

      // The invariant ADR-004's single transaction exists to hold. A user with
      // no membership has no role, so no permissions, and no way to acquire
      // either — an account that exists and can do nothing.
      const orphans = await db
        .select({ id: users.id })
        .from(users)
        .leftJoin(memberships, eq(memberships.userId, users.id))
        .where(isNull(memberships.id));

      expect(orphans).toHaveLength(0);
    });

    it('rolls back completely when provisioning fails partway', async () => {
      // Injected rather than provoked through the API, because every natural
      // failure mode is already handled: uniqueSlug derives a free slug on
      // collision, and a duplicate email is rejected before anything is
      // written. That the code has no easy way to fail halfway is good — it
      // just means the rollback has to be triggered deliberately.
      //
      // The user row is inserted before provisioning runs, so without one
      // transaction it would survive this failure.
      const spy = vi
        .spyOn(provisioning, 'provisionOrganization')
        .mockRejectedValueOnce(new Error('provisioning failed'));

      await authedAgent(app)
        .post('/v1/auth/register')
        .send(registration)
        .expect(500);

      expect(await db.select().from(users)).toHaveLength(0);
      expect(await db.select().from(organizations)).toHaveLength(0);

      spy.mockRestore();
    });

    /**
     * A new password's least length is 15, one for each code point
     * (ADR-096, R7): 14 is refused in the reader's language, as a tab that
     * still checks 12 is, and makes nothing; 15 makes the account. Both
     * hold a character outside the basic plane, which UTF-16 counts as two,
     * and the 15 an emoji's variation selector, which class-validator's
     * MinLength counts as none.
     */
    it('refuses 14 characters in each language, and takes 15', async () => {
      for (const language of SUPPORTED_LOCALES) {
        const refused = await authedAgent(app)
          .post('/v1/auth/register')
          .set('Accept-Language', language)
          .send({ ...registration, password: 'horse🐎battery🔋' })
          .expect(400);
        expect(body<{ message: string[] }>(refused).message).toEqual([
          said(language, 'validation.passwordLength'),
        ]);
      }
      expect(await db.select().from(users)).toHaveLength(0);

      await authedAgent(app)
        .post('/v1/auth/register')
        .send({ ...registration, password: 'horse✔️battery🔋' })
        .expect(201);
      expect(await db.select().from(users)).toHaveLength(1);
    });

    /**
     * A new password that has leaked, or is obvious, is refused before
     * anything is written, in the reader's language, with one code for
     * the form to mark its field (ADR-096, R1, R2, R6).
     */
    describe('a password refused', () => {
      it('refuses one the lookup says has leaked, in each language, and makes nothing', async () => {
        const lookup = leakLookupOf(app);
        lookup.answer = 'yes';

        for (const language of SUPPORTED_LOCALES) {
          const refused = await authedAgent(app)
            .post('/v1/auth/register')
            .set('Accept-Language', language)
            .send(registration)
            .expect(400);
          expectPasswordRefused(refused, 'leaked', language);
        }

        expect(lookup.asked).toEqual(SUPPORTED_LOCALES.map(() => PASSWORD));
        expect(await db.select().from(users)).toHaveLength(0);
        expect(await db.select().from(organizations)).toHaveLength(0);
        expect(await db.select().from(sessions)).toHaveLength(0);
      });

      it('refuses an obvious one, #725’s, without asking the lookup', async () => {
        for (const language of SUPPORTED_LOCALES) {
          const refused = await authedAgent(app)
            .post('/v1/auth/register')
            .set('Accept-Language', language)
            .send({ ...registration, password: '123456789101112' })
            .expect(400);
          expectPasswordRefused(refused, 'obvious', language);
        }

        expect(leakLookupOf(app).asked).toEqual([]);
        expect(await db.select().from(users)).toHaveLength(0);
      });

      it('refuses a Chinese name typed in pinyin with a birth date, without asking the lookup', async () => {
        // The walkthrough panel's senior had hers accepted (#725).
        for (const language of SUPPORTED_LOCALES) {
          const refused = await authedAgent(app)
            .post('/v1/auth/register')
            .set('Accept-Language', language)
            .send({
              ...registration,
              name: '王秀兰',
              password: 'wangxiulan19580312',
            })
            .expect(400);
          expectPasswordRefused(refused, 'obvious', language);
        }

        expect(leakLookupOf(app).asked).toEqual([]);
        expect(await db.select().from(users)).toHaveLength(0);
      });

      it('refuses the organization’s name, before the address is read: never the address’s 409', async () => {
        await authedAgent(app)
          .post('/v1/auth/register')
          .send(registration)
          .expect(201);
        leakLookupOf(app).reset();

        const refused = await authedAgent(app)
          .post('/v1/auth/register')
          .send({ ...registration, password: 'E2E Co 2026!!!!!!' })
          .expect(400);
        expectPasswordRefused(refused, 'obvious');
        expect(leakLookupOf(app).asked).toEqual([]);
        expect(await db.select().from(users)).toHaveLength(1);
      });

      it('takes the password when the lookup does not answer (R4)', async () => {
        leakLookupOf(app).answer = 'unknown';

        await authedAgent(app)
          .post('/v1/auth/register')
          .send(registration)
          .expect(201);
        expect(leakLookupOf(app).asked).toEqual([PASSWORD]);
        expect(await db.select().from(users)).toHaveLength(1);
      });
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await authedAgent(app).post('/v1/auth/register').send(registration);
      await db.delete(sessions);
    });

    it('issues no session row for a wrong password', async () => {
      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: 'wrong' })
        .expect(401);

      // A 401 that still wrote a row is invisible from outside.
      expect(await db.select().from(sessions)).toHaveLength(0);
    });

    it('issues no session row for an unknown address', async () => {
      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: 'nobody@example.com', password: PASSWORD })
        .expect(401);

      expect(await db.select().from(sessions)).toHaveLength(0);
    });

    /**
     * A password set before the least length was 15, and one the obvious
     * list would refuse now, signs in as it did: sign-in checks nothing
     * new (ADR-096, R8).
     */
    it('signs in with a 12-character password set before, asking nothing new', async () => {
      const earlier = '123456789012';
      await db
        .update(users)
        .set({ passwordHash: await app.get(PasswordService).hash(earlier) })
        .where(eq(users.email, EMAIL));
      leakLookupOf(app).reset();

      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: earlier })
        .expect(200);
      expect(leakLookupOf(app).asked).toEqual([]);
    });

    it('accepts an address in any casing', async () => {
      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL.toUpperCase(), password: PASSWORD })
        .expect(200);
    });

    it('replaces the session the cookie already carried', async () => {
      const agent = authedAgent(app);

      await agent
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
      const [first] = await db.select().from(sessions);

      await agent
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
      const rows = await db.select().from(sessions);

      // Rotation, not accumulation: the old row is gone rather than orphaned
      // in the table with no cookie pointing at it (ADR-011).
      expect(rows).toHaveLength(1);
      expect(rows[0].id).not.toBe(first.id);
    });

    // The sign-in goes on; the fault is reported (ADR-084).
    describe('when the stronger hash cannot be written', () => {
      const faults = new RecordingTracker();
      afterEach(() => faults.stop());

      it('signs in, and reports it to the error tracker', async () => {
        const passwords = app.get(PasswordService);
        vi.spyOn(passwords, 'needsRehash').mockReturnValueOnce(true);
        vi.spyOn(passwords, 'hash').mockRejectedValueOnce(
          new Error('Connection terminated unexpectedly'),
        );
        faults.start();

        await authedAgent(app)
          .post('/v1/auth/login')
          .send({ email: EMAIL, password: PASSWORD })
          .expect(200);

        const sent = await faults.sent();
        expect(sent).toHaveLength(1);
        expect(sent[0].tags).toMatchObject({ failed: 'the password rehash' });
      });
    });
  });

  describe('revocation', () => {
    it('logout deletes the row, not just the cookie', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      await agent.post('/v1/auth/logout').expect(204);

      // Clearing the cookie while the row survives leaves a live credential
      // for anyone who captured it. Revocation is deletion (ADR-011).
      expect(await db.select().from(sessions)).toHaveLength(0);
    });

    it('rejects a cookie whose row was deleted', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      // Admin disables a user, or another device signs this one out. The
      // cookie is untouched and still well-formed.
      await db.delete(sessions);

      // Must fail on the next request, not at expiry. This is the whole reason
      // ADR-011 chose server-side sessions over JWT.
      await agent.post('/v1/auth/logout').expect(401);
    });

    it('a second logout is not an error for the client', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      await agent.post('/v1/auth/logout').expect(204);
      // 401, because the session is gone — the point is that it is a clean
      // rejection rather than a 500 from deleting nothing.
      await agent.post('/v1/auth/logout').expect(401);
    });
  });

  describe('csrf', () => {
    it('rejects a state-changing request with no custom header', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      expect(await db.select().from(sessions)).toHaveLength(1);

      // An empty header is what a cross-site request can manage. SessionGuard
      // runs first, so this needs the live session cookie to reach CsrfGuard
      // at all — without it the answer would be 401.
      await agent
        .post('/v1/auth/logout')
        .set('X-Requested-With', '')
        .expect(403);
    });
  });

  describe('GET /v1/auth/me', () => {
    it('returns the caller, their organization, and their permissions', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      const res = await agent.get('/v1/auth/me').expect(200);
      const me = res.body as {
        user: { email: string; emailVerified: boolean };
        organization: { name: string } | null;
        permissions: string[];
      };

      expect(me.user.email).toBe(EMAIL);
      expect(me.user.emailVerified).toBe(false);
      expect(me.organization?.name).toBe('E2E Co');
      // Registration makes you Owner, and Owner is ALL_PERMISSIONS.
      expect(me.permissions).toHaveLength(ALL_PERMISSIONS.length);
    });

    it('requires a session', async () => {
      await authedAgent(app).get('/v1/auth/me').expect(401);
    });

    it('returns a null organization for a user with no membership', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      // Reachable through the API once member removal exists (step 7); until
      // then the row is deleted directly. The state itself is not exotic —
      // login() resolves currentOrgId to null for exactly this case.
      await db.delete(memberships);

      const res = await agent.get('/v1/auth/me').expect(200);
      const me = res.body as {
        organization: null;
        permissions: string[];
      };

      // 200 with an empty state, not 403. A 403 tells the SPA that something
      // went wrong, when what happened is that there is nothing to show.
      expect(me.organization).toBeNull();
      expect(me.permissions).toHaveLength(0);
    });
  });

  describe('email verification', () => {
    /** Pulls the token out of the link in the message that was just sent. */
    function tokenFrom(html: string): string {
      const match = /token=([\w-]+)/.exec(html);
      if (!match) throw new Error(`No token in: ${html}`);
      return match[1];
    }

    it('sends a verification email on registration', async () => {
      await authedAgent(app)
        .post('/v1/auth/register')
        .send(registration)
        .expect(201);

      // sendVerificationEmail catches everything so a dead SMTP connection
      // cannot cost someone their account — which means a missing table or an
      // unwired provider is invisible without this assertion.
      const sent = mail.lastTo(EMAIL);
      expect(sent).toBeDefined();
      expect(sent?.html).toContain('/verify-email?token=');
      expectMailBrand(app, sent);
    });

    // ADR-082: never a broken image, before the static site serves it.
    it('heads it with the name alone while the mark does not answer', async () => {
      const check = vi.mocked(app.get<MarkCheck>(MAIL_MARK_CHECK));
      check.mockResolvedValueOnce(false);
      await app.get(MailBrand).check();
      try {
        await authedAgent(app)
          .post('/v1/auth/register')
          .send(registration)
          .expect(201);

        const { mark, name } = mailBrandOf(app);
        const sent = mail.lastTo(EMAIL);
        expect(check).toHaveBeenLastCalledWith(mark);
        expect(sent?.html).not.toContain('<img');
        expectBlocksInOrder(sent?.html ?? '', [
          { kind: 'header', name, mark: null },
        ]);
        expect(sent?.text.startsWith(`${name}\n\n`)).toBe(true);
      } finally {
        // Served again, for the tests after this one.
        await app.get(MailBrand).check();
      }
    });

    it('verifies the address and spends the token', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);

      const token = tokenFrom(mail.lastTo(EMAIL)!.html);

      await agent.post('/v1/auth/verify-email').send({ token }).expect(200);

      const [user] = await db.select().from(users);
      expect(user.emailVerifiedAt).not.toBeNull();

      // Single use: the same link clicked twice is spent the second time.
      await agent.post('/v1/auth/verify-email').send({ token }).expect(400);
    });

    it('rejects an unknown token', async () => {
      await authedAgent(app)
        .post('/v1/auth/verify-email')
        .send({ token: 'a'.repeat(43) })
        .expect(400);
    });

    it('resend issues a new token and invalidates the old one', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);
      const first = tokenFrom(mail.lastTo(EMAIL)!.html);

      await agent.post('/v1/auth/verify-email/resend').expect(202);
      const second = tokenFrom(mail.lastTo(EMAIL)!.html);

      expect(second).not.toBe(first);
      // Two live links are two chances for an attacker, so issuing one spends
      // the outstanding ones.
      await agent
        .post('/v1/auth/verify-email')
        .send({ token: first })
        .expect(400);
      await agent
        .post('/v1/auth/verify-email')
        .send({ token: second })
        .expect(200);
    });
  });

  describe('password reset', () => {
    function tokenFrom(html: string): string {
      const match = /token=([\w-]+)/.exec(html);
      if (!match) throw new Error(`No token in: ${html}`);
      return match[1];
    }

    const NEW_PASSWORD = 'a-completely-different-one';

    it('sends a link for a known address', async () => {
      await authedAgent(app).post('/v1/auth/register').send(registration);
      mail.reset();

      await authedAgent(app)
        .post('/v1/auth/forgot-password')
        .send({ email: EMAIL })
        .expect(202);

      expect(mail.lastTo(EMAIL)?.html).toContain('/reset-password?token=');
      expectMailBrand(app, mail.lastTo(EMAIL));
    });

    it('answers identically for an unknown address, and sends nothing', async () => {
      await authedAgent(app)
        .post('/v1/auth/forgot-password')
        .send({ email: 'nobody@example.com' })
        .expect(202);

      // The status must match the known-address case exactly, or this is the
      // enumeration oracle login carefully is not.
      expect(mail.sent).toHaveLength(0);
    });

    it('sets the new password and revokes every session', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);
      mail.reset();

      await agent.post('/v1/auth/forgot-password').send({ email: EMAIL });
      const token = tokenFrom(mail.lastTo(EMAIL)!.html);

      await agent
        .post('/v1/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);

      // The likely reason someone is here is that an attacker holds their
      // password. A reset leaving that session live is not a recovery.
      expect(await db.select().from(sessions)).toHaveLength(0);
      // And the security email it sends (ADR-037).
      expectMailBrand(
        app,
        mail.sent.find((sent) => sent.subject === 'Your password was reset'),
      );

      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(401);

      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: NEW_PASSWORD })
        .expect(200);
    });

    /** A reset's link, live and unspent, as the person would open it. */
    async function resetLink(): Promise<string> {
      await authedAgent(app).post('/v1/auth/register').send(registration);
      mail.reset();
      await authedAgent(app)
        .post('/v1/auth/forgot-password')
        .send({ email: EMAIL });
      return tokenFrom(mail.lastTo(EMAIL)!.html);
    }

    async function resetLinkSpent(): Promise<boolean> {
      const [row] = await db
        .select({ consumedAt: authTokens.consumedAt })
        .from(authTokens)
        .where(
          and(
            eq(authTokens.purpose, 'password_reset'),
            isNull(authTokens.consumedAt),
          ),
        );
      return row === undefined;
    }

    /**
     * Refused, the password is not changed and the link still works
     * (ADR-096, R1, R9): the person types another, with no new email.
     */
    it('refuses a leaked password, changes nothing, and keeps the link', async () => {
      const token = await resetLink();
      const lookup = leakLookupOf(app);
      lookup.reset();
      lookup.answer = 'yes';

      const refused = await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(400);
      expectPasswordRefused(refused, 'leaked');
      expect(lookup.asked).toEqual([NEW_PASSWORD]);

      expect(await resetLinkSpent()).toBe(false);
      expect(await db.select().from(sessions)).toHaveLength(1);
      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
    });

    it('refuses the account’s organization’s name without asking the lookup, then takes another with the same link', async () => {
      const token = await resetLink();
      leakLookupOf(app).reset();

      const refused = await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: 'E2E Co 2026!!!!!!' })
        .expect(400);
      expectPasswordRefused(refused, 'obvious');
      expect(leakLookupOf(app).asked).toEqual([]);
      expect(await resetLinkSpent()).toBe(false);

      await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);
      expect(await resetLinkSpent()).toBe(true);
      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: NEW_PASSWORD })
        .expect(200);
    });

    // A reset after a break-in that keeps the password leaves the account
    // where it was (#904): refused before the lookup, the link kept.
    it('refuses the current password, never asking the lookup, and keeps the link', async () => {
      const token = await resetLink();
      leakLookupOf(app).reset();

      const refused = await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: PASSWORD })
        .expect(400);
      expectPasswordRefused(refused, 'sameAsCurrent');
      expect(leakLookupOf(app).asked).toEqual([]);
      expect(await resetLinkSpent()).toBe(false);
      expect(await db.select().from(sessions)).toHaveLength(1);
    });

    it('takes the password when the lookup does not answer (R4)', async () => {
      const token = await resetLink();
      leakLookupOf(app).answer = 'unknown';

      await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);
      await authedAgent(app)
        .post('/v1/auth/login')
        .send({ email: EMAIL, password: NEW_PASSWORD })
        .expect(200);
    });

    it('never asks the lookup with a bad link', async () => {
      await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token: 'a'.repeat(43), password: NEW_PASSWORD })
        .expect(400);
      expect(leakLookupOf(app).asked).toEqual([]);
    });

    it('spends the token', async () => {
      const agent = authedAgent(app);
      await agent.post('/v1/auth/register').send(registration).expect(201);
      mail.reset();

      await agent.post('/v1/auth/forgot-password').send({ email: EMAIL });
      const token = tokenFrom(mail.lastTo(EMAIL)!.html);

      await agent
        .post('/v1/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);

      await authedAgent(app)
        .post('/v1/auth/reset-password')
        .send({ token, password: 'yet-another-password' })
        .expect(400);
    });
  });
});
