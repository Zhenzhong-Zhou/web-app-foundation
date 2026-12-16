import type { IntlShape } from 'react-intl';

import type { PileLentOn } from '../api/types.gen';

/**
 * Goods at a holder's place as stock reads them (ADR-099, R10; S5a, F61):
 * a pile there names the lent records its goods are on, the server's
 * `lentOn`, empty at every place of our own. Only those records move the
 * goods, so such a row offers no actions: it says to take them back first,
 * and links each record.
 */

/** Whether a pile, or a place's piles, stand at a holder's place. */
export function isLent(piles: readonly { lentOn: PileLentOn[] }[]): boolean {
  return piles.some((pile) => pile.lentOn.length > 0);
}

/** Each record once, the day back first, as the server sends them. */
export function recordsOf(
  piles: readonly { lentOn: PileLentOn[] }[],
): PileLentOn[] {
  const seen = new Map<string, PileLentOn>();
  for (const on of piles.flatMap((pile) => pile.lentOn)) {
    if (!seen.has(on.lentRecordId)) seen.set(on.lentRecordId, on);
  }
  return [...seen.values()];
}

/**
 * "With Acme Retail" or "With our own people": the place as its records
 * name it, in the reader's language, in place of the name it is kept by.
 */
export function withHolder(records: PileLentOn[], intl: IntlShape): string {
  const [first] = records;
  return intl.formatMessage(
    {
      id: 'locations.holder.placeName',
      defaultMessage:
        '{holder, select, own_people {With our own people} other {With {name}}}',
    },
    {
      holder: first?.partnerId ? 'partner' : 'own_people',
      name: first?.holderName ?? '',
    },
  );
}

/**
 * "{quantity} with {holder}, lent on {record}", in place of "{quantity}
 * at {place}" wherever a message puts a place after "at" (F61); "on
 * consignment on {record}" for a consignment record's goods.
 */
export function withHolderOn(
  quantity: string,
  records: PileLentOn[],
  intl: IntlShape,
): string {
  const [first] = records;
  // On a consignment record, "on consignment on {record}" (ADR-099,
  // amended, words ①); a store holding goods on both kinds says both.
  const consigned = records.filter((on) => on.kind === 'consignment');
  if (consigned.length > 0) {
    const loans = records.filter((on) => on.kind !== 'consignment');
    return intl.formatMessage(
      {
        id: 'loans.lentOn.withHolderOnConsignment',
        defaultMessage:
          '{loans, select, none {{quantity} with {name}, on consignment on {consignments}} other {{quantity} with {name}, lent on {loans} and on consignment on {consignments}}}',
      },
      {
        quantity,
        name: first.holderName,
        loans:
          loans.length > 0
            ? intl.formatList(
                loans.map((on) => on.number),
                { type: 'conjunction' },
              )
            : 'none',
        consignments: intl.formatList(
          consigned.map((on) => on.number),
          { type: 'conjunction' },
        ),
      },
    );
  }
  return intl.formatMessage(
    {
      id: 'loans.lentOn.withHolderOn',
      defaultMessage:
        '{holder, select, own_people {{quantity} with our own people, lent on {record}} other {{quantity} with {name}, lent on {record}}}',
    },
    {
      quantity,
      holder: first?.partnerId ? 'partner' : 'own_people',
      name: first?.holderName ?? '',
      record: intl.formatList(
        records.map((on) => on.number),
        { type: 'conjunction' },
      ),
    },
  );
}
