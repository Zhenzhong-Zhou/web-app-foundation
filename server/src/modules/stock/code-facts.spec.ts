import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { productLockKey } from './availability';
import { keepCodeFacts, lockCodes, MOST_CODES_LOCKED } from './code-facts';
import type { Tx } from './stock.service';

const ORG = '019a0000-0000-7000-8000-0000000000aa';
const A = '019a0000-0000-7000-8000-00000000000a';
const B = '019a0000-0000-7000-8000-00000000000b';
const C = '019a0000-0000-7000-8000-00000000000c';

/** A transaction that runs nothing and keeps each statement it is given. */
function recording() {
  const dialect = new PgDialect();
  const statements: { sql: string; params: unknown[] }[] = [];
  const tx = {
    execute: (query: SQL) => {
      statements.push(dialect.sqlToQuery(query));
      return Promise.resolve({ rows: [] });
    },
  } as unknown as Tx;
  return { tx, statements };
}

/**
 * The locks a save takes first (ADR-095, 11a, S10a): the organization's
 * shared, then each code's, ADR-045's, once and in inVariantOrder, so two
 * saves over the same codes take them in the same sequence.
 */
describe('lockCodes', () => {
  it('takes the organization lock shared, then each code’s once, in variant order', async () => {
    const { tx, statements } = recording();

    await lockCodes(tx, ORG, [C, A, B, A]);

    expect(statements).toHaveLength(2);
    expect(statements[0].sql).toContain('pg_advisory_xact_lock_shared(');
    expect(statements[1].sql).toContain(
      'pg_advisory_xact_lock(hashtextextended(',
    );
    expect(statements[1].params).toEqual([
      [A, B, C].map((variantId) => productLockKey(ORG, variantId)),
    ]);
  });

  it('takes the organization lock alone, exclusive, past the codes it locks one by one', async () => {
    const { tx, statements } = recording();
    const many = Array.from(
      { length: MOST_CODES_LOCKED + 1 },
      (_, n) => `019a0000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`,
    );

    await lockCodes(tx, ORG, many);

    expect(statements).toHaveLength(1);
    expect(statements[0].sql).toContain('pg_advisory_xact_lock(');
    expect(statements[0].sql).not.toContain('_shared');
  });

  it('takes the organization lock for a save of no code, and no code’s', async () => {
    const { tx, statements } = recording();

    await lockCodes(tx, ORG, []);

    expect(statements).toHaveLength(1);
    expect(statements[0].sql).toContain('pg_advisory_xact_lock_shared(');
  });
});

describe('keepCodeFacts', () => {
  it('writes nothing for no code', async () => {
    const { tx, statements } = recording();

    await keepCodeFacts(tx, ORG, []);

    expect(statements).toHaveLength(0);
  });
});
