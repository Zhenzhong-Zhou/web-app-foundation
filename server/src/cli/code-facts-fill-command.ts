import { sql } from 'drizzle-orm';

import type { Database } from '../database/database.module';
import { fillOrganization } from '../modules/stock/code-facts-upkeep';
import { UsageError } from './org-invite-options';

export const HELP = `Fill the codes' kept facts again (ADR-095), one organization's or every one's.

  DATABASE_URL=<address> npm run code-facts:fill -- <organization id>
  DATABASE_URL=<address> npm run code-facts:fill -- --all

Each code's facts are worked out by the one rule and kept, in short batches
beside the saves; every count works them out until the fill is done.
Nothing a person sees changes.`;

/** What the command fills: one organization by id, or every one. */
export type FillTarget = { all: true } | { organizationId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The command's arguments read; a UsageError for anything else. */
export function fillTargetOf(args: readonly string[]): FillTarget {
  if (args.length === 1 && args[0] === '--all') return { all: true };
  if (args.length === 1 && UUID.test(args[0])) {
    return { organizationId: args[0].toLowerCase() };
  }
  throw new UsageError(
    args.length === 0
      ? 'Name an organization by its id, or --all.'
      : `Not an organization id, nor --all: ${args.join(' ')}`,
  );
}

/**
 * Fills each organization the target names, one at a time, and prints
 * each as it is done. Returns the exit code: 1 when an organization named
 * is not there, or a fill was set back while it ran (a change of time
 * zone, or another fill begun), which a second run finishes.
 */
export async function fillCommand(
  db: Database,
  target: FillTarget,
  out: (line: string) => void,
): Promise<number> {
  const { rows } = await db.execute<{ id: string }>(
    'all' in target
      ? sql`select o.id from organizations o order by o.id`
      : sql`select o.id from organizations o where o.id = ${target.organizationId}::uuid`,
  );
  if (rows.length === 0) {
    out(
      'all' in target
        ? 'No organization to fill.'
        : `No organization ${target.organizationId} here. Nothing was written.`,
    );
    return 'all' in target ? 0 : 1;
  }

  let code = 0;
  for (const { id } of rows) {
    const started = Date.now();
    const { filled, codes } = await fillOrganization(db, id);
    const took = `${codes} codes in ${Date.now() - started} ms`;
    if (filled) {
      out(`${id}: filled, ${took}`);
    } else {
      out(`${id}: set back while it filled (${took}): run it again`);
      code = 1;
    }
  }
  return code;
}
