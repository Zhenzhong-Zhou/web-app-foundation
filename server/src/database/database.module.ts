import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { reportFault } from '../common/faults/tracker';
import type { Env } from '../config/env';
import { PG_POOL, UNSAFE_GLOBAL_DB } from './database.tokens';
import * as schema from './schema';
import { TenantDb } from './tenant-db.service';

// Re-exported so `from './database.module'` keeps working for both tokens.
export * from './database.tokens';

export type Database = NodePgDatabase<typeof schema>;

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const HOUR = 60 * 60 * 1000;

/**
 * An idle connection the database ends (a restart, a failover) makes the
 * pool emit `error`, which with no listener stops the process (#807). The
 * pool has already dropped that connection and opens another when next
 * asked, so this only tells: each error in the log, with its code alone,
 * since a connection error's message can carry the database's address,
 * and to the tracker at most once an hour, since a restart ends every
 * idle connection at once.
 */
function watchIdleErrors(pool: Pool): void {
  const logger = new Logger('DatabaseModule');
  let reportedAt = -Infinity;
  pool.on('error', (error: Error & { code?: string }) => {
    const code = error.code ?? 'no code';
    logger.warn(
      `An idle database connection failed (${code}): the pool dropped it and opens another when needed`,
    );
    const now = Date.now();
    if (now - reportedAt >= HOUR) {
      reportedAt = now;
      reportFault(new Error(`An idle database connection failed, ${code}`), {
        failed: 'an idle database connection',
      });
    }
  });
}

/**
 * Global so feature modules don't each import DatabaseModule. The pool is
 * created once at boot and shared — creating one per module would exhaust
 * Postgres connections.
 *
 * Note what this module exports: `TenantDb` is what services inject.
 * `UNSAFE_GLOBAL_DB` and `PG_POOL` are exported for the narrow cases that are
 * legitimately tenant-less (auth, health probes, the ADR-012 retention pass)
 * and are restricted by lint rule everywhere else.
 */
@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const isTest = config.get('NODE_ENV', { infer: true }) === 'test';

        // DATABASE_URL_TEST is optional in the env schema, because it does not
        // exist in production. This is the one place that needs it, and only
        // during a test run — so the check belongs here rather than at boot.
        const url = isTest
          ? config.get('DATABASE_URL_TEST', { infer: true })
          : config.get('DATABASE_URL', { infer: true });

        if (!url) {
          throw new Error('DATABASE_URL_TEST is required when NODE_ENV=test');
        }

        const pool = new Pool({
          connectionString: url,
          max: 10,
          idleTimeoutMillis: 30_000,
          // Fail fast rather than hanging forever on an unreachable database.
          connectionTimeoutMillis: 5_000,
          // JIT off (ADR-051). Postgres compiles a statement estimated past
          // jit_above_cost to machine code before running it: at the large
          // volume that took 90 to 145 ms on each of Inventory's counts,
          // more than the 84 to 95 ms of the work itself. The app's reads
          // are short, so the compile never pays for itself. Set on the
          // pool, so production, the tests, the timed runs and the plan
          // check, which uses this pool, all read the same way. A
          // DATABASE_URL carrying its own `options` would replace this.
          options: '-c jit=off',
        });
        watchIdleErrors(pool);
        return pool;
      },
    },
    {
      provide: UNSAFE_GLOBAL_DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): Database => drizzle(pool, { schema }),
    },
    TenantDb,
  ],
  exports: [TenantDb, UNSAFE_GLOBAL_DB, PG_POOL],
})
export class DatabaseModule implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseModule.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  /**
   * Requires app.enableShutdownHooks() in main.ts. Without this the pool keeps
   * its sockets open: the tests hang after running, and SIGTERM in production
   * drops in-flight queries instead of draining them.
   */
  async onApplicationShutdown(signal?: string): Promise<void> {
    this.logger.log(`Closing pg pool (${signal ?? 'shutdown'})`);
    await this.pool.end();
  }
}
