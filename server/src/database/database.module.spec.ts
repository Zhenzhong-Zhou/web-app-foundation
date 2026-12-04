import { type FactoryProvider, Logger } from '@nestjs/common';
import { MODULE_METADATA } from '@nestjs/common/constants';
import type { Pool } from 'pg';

import { RecordingTracker } from '../../test/utils/recording-tracker';
import { configOf } from '../config/config-of';
import { DatabaseModule, PG_POOL } from './database.module';

const ADDRESS = 'db.internal.example:5432';

/** The pool as the module builds it at boot; it connects only when asked. */
function bootPool(): Pool {
  const providers = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    DatabaseModule,
  ) as FactoryProvider[];
  const provider = providers.find((each) => each.provide === PG_POOL);
  return provider!.useFactory(
    configOf({
      NODE_ENV: 'test',
      DATABASE_URL_TEST: `postgres://app@${ADDRESS}/app`,
    }),
  ) as Pool;
}

/** The error an idle connection reports when the database ends it. */
function terminated(): Error {
  return Object.assign(
    new Error(
      `terminating connection due to administrator command (${ADDRESS})`,
    ),
    { code: '57P01' },
  );
}

function logged(): string[] {
  const lines: string[] = [];
  for (const level of ['log', 'warn', 'error'] as const) {
    vi.spyOn(Logger.prototype, level).mockImplementation(
      (...args: unknown[]) => {
        lines.push(args.map(String).join(' '));
      },
    );
  }
  return lines;
}

describe('DatabaseModule: an idle connection the database ends (#807)', () => {
  const tracker = new RecordingTracker();
  let pool: Pool;

  beforeEach(() => {
    tracker.start();
    pool = bootPool();
  });

  afterEach(async () => {
    await pool.end();
    await tracker.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('logs each error with its code, reports it at most once an hour, and the process goes on', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-04T17:18:00Z'));
    const lines = logged();

    // With no listener, emit throws: Node's uncaught exception.
    for (let connection = 0; connection < 10; connection++) {
      expect(() => pool.emit('error', terminated())).not.toThrow();
    }

    expect(lines).toHaveLength(10);
    expect(lines[0]).toMatch(
      /^An idle database connection failed \(57P01\): the pool dropped it/,
    );
    const reports = await tracker.sent();
    expect(reports).toHaveLength(1);
    expect(reports[0].tags).toMatchObject({
      failed: 'an idle database connection',
    });
    expect(reports[0].exception?.values?.[0]?.value).toBe(
      'An idle database connection failed, 57P01',
    );
    expect(JSON.stringify([lines, reports])).not.toContain(ADDRESS);

    // 59 minutes on, still the one report; an hour on, the next.
    vi.setSystemTime(new Date('2026-12-04T18:17:00Z'));
    pool.emit('error', terminated());
    expect(await tracker.sent()).toHaveLength(1);
    vi.setSystemTime(new Date('2026-12-04T18:18:00Z'));
    pool.emit('error', terminated());
    expect(await tracker.sent()).toHaveLength(2);
  });
});
