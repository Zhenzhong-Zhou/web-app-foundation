import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import {
  supplierReturns,
  type SupplierReturnStatus,
} from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';

/** A supplier return that does not exist, or is another organization's. */
export const NO_SUCH_RETURN = () =>
  t({
    id: 'supplierReturns.suchSupplierReturn',
    defaultMessage: 'No such supplier return',
  });

/**
 * A status as a refusal says it, "SR-… is waiting for the supplier, so…":
 * the words of Returns, To suppliers' quick filters (ADR-098, R8), one
 * phrase for every refusal by status.
 */
export const statusPhrase = (status: SupplierReturnStatus): Translatable =>
  t(
    {
      id: 'supplierReturns.statusPhrase',
      defaultMessage:
        '{status, select, open {still to ship back} sent {waiting for the supplier} closed {closed} other {cancelled}}',
    },
    { status },
  );

/**
 * The supplier return, locked, whatever its status: a ship back, its undo,
 * its details and the supplier's answer start here, each saying what its
 * status lets it do.
 */
export async function lockReturn(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
) {
  const [row] = await tx
    .select()
    .from(supplierReturns)
    .where(
      and(
        eq(supplierReturns.organizationId, organizationId),
        eq(supplierReturns.id, supplierReturnId),
      ),
    )
    .for('update');
  if (!row) throw new NotFoundException(NO_SUCH_RETURN());
  return row;
}

/** Why a return no longer open cannot be changed or cancelled. */
export function notOpenToChange(
  row: { number: string; status: SupplierReturnStatus },
  doing: 'change' | 'cancel',
) {
  return new ConflictException(
    t(
      {
        id: 'supplierReturns.notOpen',
        defaultMessage:
          '{number} is {status}, so it can no longer be {doing, select, cancel {cancelled} other {changed}}.',
      },
      { number: row.number, status: statusPhrase(row.status), doing },
    ),
  );
}

/**
 * The supplier return, locked, and only while it is open (ADR-098, A3):
 * changing and cancelling one start here.
 */
export async function lockOpen(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
  doing: 'change' | 'cancel',
) {
  const row = await lockReturn(tx, organizationId, supplierReturnId);
  if (row.status !== 'open') throw notOpenToChange(row, doing);
  return row;
}
