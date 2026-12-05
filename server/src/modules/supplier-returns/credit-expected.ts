import { type SQL, sql } from 'drizzle-orm';

import { minorUnits } from '../../common/money';
import type { Transaction } from '../../database/database.module';

/**
 * The credit expected (ADR-098, R5, A1): what a supplier owes back for a
 * return, from each line's price as bought, or as typed with no purchase,
 * never the cost it left at. One currency at a time, before tax. Each line
 * is rounded to its currency's minor units, then summed, as an order's
 * lines and totals are (ADR-035's amendment, #125). Only the lines that say
 * Credit count, by their answer once recorded and the one wanted until
 * then; an unpriced line counts for nothing.
 *
 * One piece of SQL (ADR-025, ADR-055): the return's read, the raise
 * dialog's preview and Returns' list each ask it of their own lines, so
 * what the dialog shows is what the page shows after raising.
 */

/**
 * A currency's minor units in SQL, Intl's as money.ts reads them: the
 * currencies Intl knows whose are not 2, and 2 for every other. Built once,
 * of three capital letters each, so it is written into the statement.
 */
const PLACES = (() => {
  const odd = Intl.supportedValuesOf('currency')
    .filter((code) => /^[A-Z]{3}$/.test(code))
    .map((code) => [code, minorUnits(code)] as const)
    .filter(([, places]) => places !== 2);
  return odd.map(([code, places]) => `when '${code}' then ${places}`).join(' ');
})();

/** The minor units of the currency in this column. */
export function placesOf(currency: SQL): SQL {
  return sql`(case ${currency} ${sql.raw(PLACES)} else 2 end)`;
}

/**
 * The lines of stored returns, as the credit expected reads them: `key`
 * the line's id, `quantity`, `unit_price`, `currency` and `answer`, its
 * own once recorded, else the one wanted. `supplierReturnId` may name an
 * outer query's column, so a list asks it of each row.
 */
export function storedLines(organizationId: SQL, supplierReturnId: SQL): SQL {
  return sql`
    select srl.id::text as key, srl.quantity, srl.unit_price, srl.currency,
      coalesce(srl.answer, srl.answer_wanted) as answer
    from supplier_return_lines srl
    where srl.organization_id = ${organizationId}
      and srl.supplier_return_id = ${supplierReturnId}
  `;
}

/**
 * Each line's amount, its quantity times its price at its currency's minor
 * units, null where it has no price; and whether it counts towards the
 * credit expected. `lines` is a select of storedLines' columns.
 */
export function lineAmounts(lines: SQL): SQL {
  return sql`
    select l.key, l.unit_price, l.currency, l.answer = 'credit' as credited,
      round(l.quantity * l.unit_price, ${placesOf(sql`l.currency`)}) as amount
    from (${lines}) l
  `;
}

/** The credit expected over these lines, one row a currency, by its code. */
export function creditExpectedSql(lines: SQL): SQL {
  return sql`
    select a.currency, sum(a.amount) as amount
    from (${lineAmounts(lines)}) a
    where a.credited and a.amount is not null
    group by a.currency
  `;
}

/** An amount in a currency, as the API sends money. */
export interface Money {
  currency: string;
  amount: string;
}

/**
 * Each line's amount by its key, with its price as kept (numeric(18, 4)),
 * and the credit expected by currency.
 */
export interface CreditExpected {
  amounts: Map<string, string | null>;
  prices: Map<string, string | null>;
  byCurrency: Money[];
}

/** Asks the piece of these lines, in one statement. */
export async function creditExpected(
  tx: Transaction,
  lines: SQL,
): Promise<CreditExpected> {
  const { rows } = await tx.execute<{
    key: string | null;
    currency: string | null;
    amount: string | null;
    unit_price: string | null;
  }>(sql`
    select a.key, null as currency, a.amount::text as amount,
      a.unit_price::numeric(18, 4)::text as unit_price
    from (${lineAmounts(lines)}) a
    union all
    select null, e.currency, e.amount::text, null
    from (${creditExpectedSql(lines)}) e
    order by 2 nulls first, 1
  `);
  const priced = rows.filter((row) => row.key !== null);
  return {
    amounts: new Map(priced.map((row) => [row.key!, row.amount])),
    prices: new Map(priced.map((row) => [row.key!, row.unit_price])),
    byCurrency: rows
      .filter((row) => row.key === null)
      .map((row) => ({ currency: row.currency!, amount: row.amount! })),
  };
}
