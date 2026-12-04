import { ConflictException } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { t } from '../../i18n/translate';
import type { Tx } from '../stock/stock.service';

/**
 * The names signed on a pick list, as a shipment that follows it keeps
 * them (ADR-097, R16): typed, trimmed by the DTO, null for none.
 */
export interface SignedNames {
  pickedBy: string | null;
  checkedBy: string | null;
}

/** Which of the two names a shipment that follows a list must give. */
export interface NamesNeeded {
  pickedBy: boolean;
  checkedBy: boolean;
}

/** The organization's rules for shipping, read in one go. */
export interface ShippingRules {
  /** Ship needs a pick list (ADR-097, R14), off unless turned on. */
  needsList: boolean;
  /** The names a shipment that follows a list must give (R16, S33a). */
  names: NamesNeeded;
}

/**
 * The organization's two switches, one read of its row (review 22): Ship
 * needs a pick list (R14); and which names it requires of a shipment that
 * follows a list (R16, S33a), Picked by while Ship needs a pick list,
 * Checked by too while a second person checks each shipment, which the
 * table never has on alone. Both off, either name may be empty.
 */
export async function shippingRules(
  tx: Tx,
  organizationId: string,
): Promise<ShippingRules> {
  const [row] = (
    await tx.execute<{
      ship_needs_pick_list: boolean;
      ship_needs_second_check: boolean;
    }>(sql`
      select o.ship_needs_pick_list, o.ship_needs_second_check
      from organizations o
      where o.id = ${organizationId}::uuid
    `)
  ).rows;
  const needsList = row?.ship_needs_pick_list ?? false;
  return {
    needsList,
    names: {
      pickedBy: needsList,
      checkedBy: needsList && (row?.ship_needs_second_check ?? false),
    },
  };
}

/** Which names the organization requires, where nothing else is read. */
export async function namesNeeded(
  tx: Tx,
  organizationId: string,
): Promise<NamesNeeded> {
  return (await shippingRules(tx, organizationId)).names;
}

/**
 * The rule for the names, in one place (R16, S33a), which Ship and a
 * correction in Edit shipment details both call for a shipment that
 * follows a list: a name the organization requires must be given, and
 * with a second person's check, Checked by must be another name than
 * Picked by, compared trimmed and whatever the capitals. Each refusal,
 * 409, carries a code of its own, so the dialog says it at its field.
 * The app compares names only: it cannot tell who wrote one, which the
 * signed paper and #670's sign-off do.
 */
export function assertSignedNames(
  names: SignedNames,
  needed: NamesNeeded,
): void {
  if (needed.pickedBy && !names.pickedBy) {
    throw new ConflictException(
      withCode(
        t({
          id: 'orders.ship.pickedByNeeded',
          defaultMessage:
            'Enter who picked this shipment, as signed on the list.',
        }),
        ERROR_CODES.pickedByNeeded,
      ),
    );
  }
  if (needed.checkedBy && !names.checkedBy) {
    throw new ConflictException(
      withCode(
        t({
          id: 'orders.ship.checkedByNeeded',
          defaultMessage:
            'Enter who checked this shipment, as signed on the list.',
        }),
        ERROR_CODES.checkedByNeeded,
      ),
    );
  }
  if (
    needed.checkedBy &&
    names.pickedBy &&
    names.checkedBy &&
    sameName(names.pickedBy, names.checkedBy)
  ) {
    throw new ConflictException(
      withCode(
        t({
          id: 'orders.ship.checkedBySamePerson',
          defaultMessage:
            'Checked by must be a different person from Picked by. Enter the name of whoever checked it.',
        }),
        ERROR_CODES.checkedBySamePerson,
      ),
    );
  }
}

/** One name, whatever the capitals and the spaces around it. */
function sameName(one: string, other: string): boolean {
  return one.trim().toLowerCase() === other.trim().toLowerCase();
}
