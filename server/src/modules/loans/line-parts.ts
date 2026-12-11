import { ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import { t } from '../../i18n/translate';

/**
 * Edit may not remove a line a past part names (review 2): on a record
 * still to hand over, or a borrowed one with nothing standing, every such
 * part is one undone, a take-back, a close or a give-back, which History
 * keeps with its line. The first such line of `lines` is refused (409),
 * named as the record names it, before anything is removed; the keys'
 * RESTRICT is the backstop. `partLines` is a subquery of the line ids the
 * record's parts name.
 */
export async function refuseLinesWithParts(
  tx: Transaction,
  organizationId: string,
  lines: { id: string; item: string }[],
  partLines: SQL,
): Promise<void> {
  if (!lines.length) return;
  const { rows } = await tx.execute<{ id: string }>(sql`
    select p.line_id as id
    from ${partLines} as p(line_id)
    where p.line_id in (${sql.join(
      lines.map((line) => sql`${line.id}::uuid`),
      sql`, `,
    )})
    -- The first of the record's lines, by id, as its lines are read, so
    -- the refusal names the same one each time (2nd 28).
    order by p.line_id
    limit 1
  `);
  const [named] = rows;
  if (!named) return;
  const line = lines.find((one) => one.id === named.id)!;
  throw new ConflictException(
    t(
      {
        id: 'loans.lineHoldsHistory',
        defaultMessage:
          '{item} can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
      },
      { item: line.item },
    ),
  );
}
