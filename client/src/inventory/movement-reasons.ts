import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from 'react-intl';

import type { MovementReason } from '../lib/api-names';

/**
 * Why stock moved, as the server records it (ADR-023), in the order the
 * movements filter offers them, goods back to a supplier beside goods
 * back from a customer (ADR-098, R8). Each reads in the boards' words,
 * Received, Corrected, Used in a run, as the export writes them (ADR-093,
 * 100a), with its capital wherever it stands alone (136a).
 */
export const MOVEMENT_REASONS = [
  'receipt',
  'shipment',
  'transfer',
  'adjustment',
  'production',
  'consumption',
  'sample',
  'return',
  'supplier_return',
  'lot_change',
] as const satisfies readonly MovementReason[];

/** What a correction says it was, chosen when the count is corrected. */
export const REASON_DETAILS = [
  'miscount',
  'damaged',
  'expired',
  'lost',
  'found',
] as const;

/** Every reason the server records has its words: the compiler says so. */
const REASONS: Record<MovementReason, MessageDescriptor> = defineMessages({
  receipt: { id: 'inventory.reason.receipt', defaultMessage: 'Received' },
  shipment: { id: 'inventory.reason.shipment', defaultMessage: 'Shipped' },
  transfer: { id: 'inventory.reason.transfer', defaultMessage: 'Moved' },
  adjustment: {
    id: 'inventory.reason.adjustment',
    defaultMessage: 'Corrected',
  },
  production: { id: 'inventory.reason.production', defaultMessage: 'Made' },
  consumption: {
    id: 'inventory.reason.consumption',
    defaultMessage: 'Used in a run',
  },
  sample: { id: 'inventory.reason.sample', defaultMessage: 'Sampled' },
  return: { id: 'inventory.reason.return', defaultMessage: 'Returned' },
  /** Goods shipped back to their supplier on a supplier return (ADR-098). */
  supplier_return: {
    id: 'inventory.reason.supplierReturn',
    defaultMessage: 'Returned to supplier',
  },
  /**
   * Stock put from one lot into another at one place, counted in neither
   * In nor Out (ADR-094, 4a): as lot tracking starts, between two of the
   * item's lots, or stock back from before tracking into its first lot.
   * The three as one kind, the filter's and its chip's name; a row reads
   * its own action's (`lotChangeLabel`, U1), so no row says it.
   */
  lot_change: {
    id: 'inventory.reason.lotChanges',
    defaultMessage: 'Lot changes',
  },
});

/**
 * Which lot change a movement is, its detail, each read as the action
 * that made it, the name its menu, its dialog or the Activity log gives
 * it, in place of "Lot changed: …" (ADR-094, U1).
 */
const LOT_CHANGES = defineMessages({
  lots_started: {
    id: 'inventory.lotChange.lotsStarted',
    defaultMessage: 'Lot tracking started',
  },
  between_lots: {
    id: 'inventory.lotChange.betweenLots',
    defaultMessage: 'Moved to another lot',
  },
  from_before: {
    id: 'inventory.lotChange.fromBefore',
    defaultMessage: 'Back from before lot tracking',
  },
});

/**
 * Why stock was received with no order (ADR-094, R11), as Receive stock
 * asks it and the server keeps it, `other` with a note or without.
 */
export const RECEIPT_DETAILS = [
  'opening',
  'returned',
  'sample',
  'other',
] as const;

/**
 * A correction's details by name, a receipt's with no order, Movements
 * reading "Received: opening stock" (R11), a voided shipment's goods
 * back, the server's `shipment_voided`, which no one chooses (#647), and
 * a supplier return's goods back on the shelf, its ship back undone,
 * "Corrected: ship back undone" (ADR-098, R4), and a lent record's moves
 * (ADR-099).
 */
const DETAILS = defineMessages({
  miscount: { id: 'inventory.detail.miscount', defaultMessage: 'Miscount' },
  damaged: { id: 'inventory.detail.damaged', defaultMessage: 'Damaged' },
  expired: { id: 'inventory.detail.expired', defaultMessage: 'Expired' },
  lost: { id: 'inventory.detail.lost', defaultMessage: 'Lost' },
  found: { id: 'inventory.detail.found', defaultMessage: 'Found' },
  opening: { id: 'inventory.detail.opening', defaultMessage: 'Opening stock' },
  returned: { id: 'inventory.detail.returned', defaultMessage: 'Returned' },
  sample: { id: 'inventory.detail.sample', defaultMessage: 'A sample' },
  other: { id: 'inventory.detail.other', defaultMessage: 'Other' },
  shipment_voided: {
    id: 'inventory.detail.shipmentVoided',
    defaultMessage: 'Shipment voided',
  },
  ship_back_undone: {
    id: 'inventory.detail.shipBackUndone',
    defaultMessage: 'Ship back undone',
  },
  // A lent record's moves (ADR-099, R10): "Moved: lent", "Moved: taken
  // back", and each undo, the record named beside them.
  lent: { id: 'inventory.detail.lent', defaultMessage: 'Lent' },
  // A hand-over to a store, worded by its record's kind on the server
  // (ADR-099, amended, CS4a): "Moved: on consignment".
  on_consignment: {
    id: 'inventory.detail.onConsignment',
    defaultMessage: 'On consignment',
  },
  taken_back: {
    id: 'inventory.detail.takenBack',
    defaultMessage: 'Taken back',
  },
  hand_over_undone: {
    id: 'inventory.detail.handOverUndone',
    defaultMessage: 'Hand-over undone',
  },
  take_back_undone: {
    id: 'inventory.detail.takeBackUndone',
    defaultMessage: 'Take-back undone',
  },
  close_undone: {
    id: 'inventory.detail.closeUndone',
    defaultMessage: 'Close undone',
  },
});

/**
 * A reason's name, with its capital, as it stands alone: the Reason
 * filter, its chip and the Why column (136a). One this client does not
 * know is shown as it came.
 */
export function reasonLabel(reason: string, intl: IntlShape): string {
  return reason in REASONS
    ? intl.formatMessage(REASONS[reason as MovementReason])
    : reason;
}

/**
 * A correction's or a receipt's detail by name, likewise: Correct the
 * count's Why and Receive stock's Why is there no order?.
 */
export function reasonDetailLabel(detail: string, intl: IntlShape): string {
  return detail in DETAILS
    ? intl.formatMessage(DETAILS[detail as keyof typeof DETAILS])
    : detail;
}

/**
 * A lot change by its action, "Moved to another lot" (ADR-094, U1); null
 * for a detail this tab does not know, which reads as its reason and
 * detail, as any other does.
 */
export function lotChangeLabel(
  detail: string | null,
  intl: IntlShape,
): string | null {
  return detail !== null && detail in LOT_CHANGES
    ? intl.formatMessage(LOT_CHANGES[detail as keyof typeof LOT_CHANGES])
    : null;
}

/**
 * A reason or a detail inside a sentence, its first letter in lower case,
 * as the glossary writes a detail after its reason, "Corrected: found",
 * and the no-result line names a reason, "No movements match: sampled".
 */
export function inSentence(word: string, intl: IntlShape): string {
  return word.charAt(0).toLocaleLowerCase(intl.locale) + word.slice(1);
}

/**
 * The columns a list of movements shows, shared by the movements page and
 * a pile's history so the two read the same; In, Out and Balance a stock
 * card's (ADR-093, the glossary's).
 */
export const MOVEMENT_HEADINGS = defineMessages({
  when: { id: 'inventory.movements.when', defaultMessage: 'When' },
  item: { id: 'inventory.item', defaultMessage: 'Item' },
  change: { id: 'inventory.movements.change', defaultMessage: 'Change' },
  in: { id: 'inventory.movements.in', defaultMessage: 'In' },
  out: { id: 'inventory.movements.out', defaultMessage: 'Out' },
  balance: { id: 'inventory.movements.balance', defaultMessage: 'Balance' },
  reason: { id: 'inventory.movements.reason', defaultMessage: 'Reason' },
  fromTo: { id: 'inventory.movements.fromTo', defaultMessage: 'From → to' },
  lot: { id: 'inventory.lot', defaultMessage: 'Lot' },
  for: { id: 'inventory.movements.for', defaultMessage: 'For' },
  where: { id: 'inventory.movements.where', defaultMessage: 'Where' },
  by: { id: 'inventory.movements.by', defaultMessage: 'By' },
  /** Who, once the person who made the movement was anonymised (ADR-012). */
  deletedUser: {
    id: 'inventory.movements.deletedUser',
    defaultMessage: 'Deleted user',
  },
});

/** A correction's Why a person chose, as against a document's undo. */
export function isOwnWhy(detail: string): boolean {
  return (REASON_DETAILS as readonly string[]).includes(detail);
}

/**
 * A movement's reason in words, with its detail where it has one; a lot
 * change by its action alone, "Lot tracking started", "Moved to another
 * lot" or "Back from before lot tracking" (ADR-094, U1). The one wording
 * Movements and a lot's cost panel both read (ADR-098's review 56).
 */
export function reasonInWords(
  movement: { reason: string; reasonDetail: string | null },
  intl: IntlShape,
): string {
  const action =
    movement.reason === 'lot_change'
      ? lotChangeLabel(movement.reasonDetail, intl)
      : null;
  if (action) return action;
  const reason = reasonLabel(movement.reason, intl);
  return movement.reasonDetail
    ? intl.formatMessage(
        {
          id: 'inventory.movements.reasonDetail',
          defaultMessage: '{reason}: {detail}',
        },
        {
          reason,
          detail: inSentence(
            reasonDetailLabel(movement.reasonDetail, intl),
            intl,
          ),
        },
      )
    : reason;
}
