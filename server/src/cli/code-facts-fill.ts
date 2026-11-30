import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import type { Database } from '../database/database.module';
import * as schema from '../database/schema';
import { fillCommand, fillTargetOf, HELP } from './code-facts-fill-command';
import {
  checkedDatabaseUrl,
  databaseTarget,
  UsageError,
} from './org-invite-options';

/**
 * `npm run code-facts:fill -- <organization id> | --all` (ADR-095, R8,
 * R10): fills the codes' kept facts again, as the hourly timer does for an
 * organization not filled; for after a restore, or a database the timer
 * has not reached. The deploy needs it never: the timer fills after the
 * application listens.
 *
 * It reads only its own process's DATABASE_URL, never `.env`, as
 * org:invite does, and shows where it writes. It boots no Nest
 * application, so no timer starts: one connection, and the functions the
 * timer calls.
 */

const out = (text: string): void => {
  process.stdout.write(`${text}\n`);
};
const fail = (text: string): void => {
  process.stderr.write(`${text}\n`);
};

async function main(): Promise<number> {
  let target: ReturnType<typeof fillTargetOf>;
  let databaseUrl: string;
  try {
    target = fillTargetOf(process.argv.slice(2));
    databaseUrl = checkedDatabaseUrl(process.env.DATABASE_URL ?? '');
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    fail(`${error.message}\n\n${HELP}`);
    return 2;
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 2,
    connectionTimeoutMillis: 10_000,
  });
  const db: Database = drizzle(pool, { schema });
  try {
    out(`Filling the kept facts on ${databaseTarget(databaseUrl)}`);
    return await fillCommand(db, target, out);
  } finally {
    await pool.end();
  }
}

void main().then((code) => {
  process.exitCode = code;
});
