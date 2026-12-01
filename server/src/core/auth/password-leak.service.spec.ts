import { createHash } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { RecordingTracker } from '../../../test/utils/recording-tracker';
import { VERSION } from '../../common/version';
import { configOf } from '../../config/config-of';
import {
  LEAK_LOOKUP_USER_AGENT,
  type LeakAnswer,
  PasswordLeakService,
} from './password-leak.service';

const PASSWORD = 'a lantern by the quiet harbour';
const HASH = createHash('sha1').update(PASSWORD).digest('hex').toUpperCase();
const PREFIX = HASH.slice(0, 5);
const REST = HASH.slice(5);

/** Another hash's rest, as the service lists its neighbours. */
const OTHER = '0018A45C4D1DEF81644B54AB7F969B88D65';

type Fetch = typeof fetch;

/** A stand-in fetch, answering with the body and status given. */
function answering(body: string, status = 200) {
  return vi.fn<Fetch>(() => Promise.resolve(new Response(body, { status })));
}

/** A stand-in fetch that never answers until its request is aborted. */
function hanging() {
  return vi.fn<Fetch>(
    (_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        signal?.addEventListener('abort', () => reject(signal.reason as Error));
      }),
  );
}

function lookup(setting: 'hibp' | 'off' = 'hibp'): PasswordLeakService {
  return new PasswordLeakService(configOf({ PASSWORD_LEAK_CHECK: setting }));
}

/** Everything the service logged, at any level. */
function logged(): string[] {
  const lines: string[] = [];
  for (const level of ['log', 'warn', 'error', 'debug', 'verbose'] as const) {
    vi.spyOn(Logger.prototype, level).mockImplementation(
      (...args: unknown[]) => {
        lines.push(args.map(String).join(' '));
      },
    );
  }
  return lines;
}

/** Neither the password, its hash, nor the five characters sent. */
function expectNothingOfThePassword(text: string): void {
  expect(text).not.toContain(PASSWORD);
  expect(text).not.toContain(PREFIX);
  expect(text).not.toContain(REST);
  expect(text.toLowerCase()).not.toContain(HASH.toLowerCase());
}

/**
 * The leak lookup (ADR-096, R1, R3 to R5): five characters of the SHA-1
 * sent, the rest compared here; not known when off or when the service
 * fails, which is logged and reported at most once an hour.
 */
describe('PasswordLeakService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('sends five characters of the SHA-1 in capitals, asks for padding, names the application, and nothing else of the password', async () => {
    const fetch = answering(`${OTHER}:2\r\n`);
    vi.stubGlobal('fetch', fetch);

    await lookup().leaked(PASSWORD);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [address, init] = fetch.mock.calls[0];
    expect(address).toBe(`https://api.pwnedpasswords.com/range/${PREFIX}`);
    expect(PREFIX).toMatch(/^[0-9A-F]{5}$/);
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toEqual({
      'Add-Padding': 'true',
      'User-Agent': `web-app-foundation/${VERSION}`,
    });
    expect(LEAK_LOOKUP_USER_AGENT).toBe(`web-app-foundation/${VERSION}`);
    expect(Object.keys(init ?? {}).sort()).toEqual(['headers', 'signal']);
    expect(init?.signal).toBeInstanceOf(AbortSignal);

    const sent = JSON.stringify([address, init?.headers]);
    expect(sent).not.toContain(PASSWORD);
    expect(sent).not.toContain(REST);
  });

  it('answers yes when the rest of the hash is listed with a count', async () => {
    vi.stubGlobal(
      'fetch',
      answering(
        `${OTHER}:2\r\n${REST}:3\r\n0018A45C4D1DEF81644B54AB7F969B88D66:0`,
      ),
    );

    expect(await lookup().leaked(PASSWORD)).toBe<LeakAnswer>('yes');
  });

  it('answers no when the rest of the hash is not listed', async () => {
    vi.stubGlobal('fetch', answering(`${OTHER}:2\r\n`));

    expect(await lookup().leaked(PASSWORD)).toBe<LeakAnswer>('no');
  });

  it('reads a padded row, whose count is 0, as no match', async () => {
    vi.stubGlobal('fetch', answering(`${OTHER}:2\r\n${REST}:0\r\n`));

    expect(await lookup().leaked(PASSWORD)).toBe<LeakAnswer>('no');
  });

  it('waits two seconds for an answer, then answers not known', async () => {
    vi.useFakeTimers();
    // Node's AbortSignal.timeout runs on a clock fake timers cannot reach:
    // the same wait, on the faked one.
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation((ms: number) => {
        const controller = new AbortController();
        setTimeout(
          () =>
            controller.abort(
              new DOMException('The operation timed out.', 'TimeoutError'),
            ),
          ms,
        );
        return controller.signal;
      });
    vi.stubGlobal('fetch', hanging());
    const lines = logged();

    let answer: LeakAnswer | undefined;
    void lookup()
      .leaked(PASSWORD)
      .then((value) => {
        answer = value;
      });

    await vi.advanceTimersByTimeAsync(1999);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toBe<LeakAnswer>('unknown');
    expect(timeout).toHaveBeenCalledWith(2000);
    expect(lines).toEqual([
      expect.stringContaining('no answer within 2 seconds'),
    ]);
  });

  it.each([
    ['an answer other than 200', answering('Too many requests', 429)],
    ['a server error', answering('', 503)],
    [
      'a request that fails',
      vi.fn<Fetch>(() =>
        Promise.reject(
          new TypeError('fetch failed', {
            cause: Object.assign(new Error('getaddrinfo ENOTFOUND'), {
              code: 'ENOTFOUND',
            }),
          }),
        ),
      ),
    ],
  ])(
    'answers not known for %s, with a warning that says what failed and nothing of the password',
    async (_case, fetch) => {
      vi.stubGlobal('fetch', fetch);
      const lines = logged();

      expect(await lookup().leaked(PASSWORD)).toBe<LeakAnswer>('unknown');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(
        /^The password leak lookup failed, (it answered \d{3}|the request failed with ENOTFOUND): the password was checked against the obvious list alone/,
      );
      expectNothingOfThePassword(lines.join('\n'));
    },
  );

  describe('its failures, told to the error tracker', () => {
    const tracker = new RecordingTracker();

    beforeEach(() => tracker.start());
    afterEach(() => tracker.stop());

    it('reports ten failures in a row once, then again an hour later, saying what failed and nothing of the password', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-01T17:00:00Z'));
      vi.stubGlobal('fetch', answering('', 503));
      const lines = logged();
      const service = lookup();

      for (let failure = 0; failure < 10; failure++) {
        expect(await service.leaked(PASSWORD)).toBe<LeakAnswer>('unknown');
        vi.setSystemTime(Date.now() + 5 * 60 * 1000);
      }

      const reports = await tracker.sent();
      expect(lines).toHaveLength(10);
      expect(reports).toHaveLength(1);
      expect(reports[0].tags).toMatchObject({
        failed: 'the password leak lookup',
      });
      expect(reports[0].exception?.values?.[0]?.value).toBe(
        'The password leak lookup failed, it answered 503',
      );
      expectNothingOfThePassword(JSON.stringify(reports[0]));

      // 50 minutes since the report; an hour from it, the next one.
      await service.leaked(PASSWORD);
      expect(await tracker.sent()).toHaveLength(1);
      vi.setSystemTime(new Date('2026-12-01T18:00:00Z'));
      await service.leaked(PASSWORD);
      expect(await tracker.sent()).toHaveLength(2);
    });
  });

  it('sends nothing when PASSWORD_LEAK_CHECK is off, and answers not known', async () => {
    const fetch = answering(`${REST}:3\r\n`);
    vi.stubGlobal('fetch', fetch);
    const lines = logged();

    expect(await lookup('off').leaked(PASSWORD)).toBe<LeakAnswer>('unknown');
    expect(fetch).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });

  it('says at start whether it is on, with the host it asks, or off', () => {
    expect(lookup('hibp').startLine()).toBe(
      'Password leak check on: asks api.pwnedpasswords.com',
    );
    expect(lookup('off').startLine()).toBe(
      'Password leak check off: PASSWORD_LEAK_CHECK is off',
    );
  });
});
