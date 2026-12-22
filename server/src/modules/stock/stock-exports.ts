import { asQuantity, type ExportColumn, inWords } from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import type { Locale } from '../../common/locales';
import {
  CLOSE_UNDONE,
  HAND_OVER_UNDONE,
  LENT,
  LOT_CHANGE_WORDS,
  MOVEMENT_REASON_WORDS,
  ON_CONSIGNMENT,
  type ReceiptDetail,
  SHIP_BACK_UNDONE,
  SHIPMENT_VOIDED,
  TAKE_BACK_UNDONE,
  TAKEN_BACK,
} from '../../common/movement-reasons';
import { dayIn, momentIn, todayIn, zonePlaceIn } from '../../common/today';
import { UNIT_WORDS } from '../../common/units';
import type {
  LotExpiry,
  ReorderRule,
  ReorderSource,
} from '../../database/schema';
import type { Translatable } from '../../i18n/translate';
import { t, translate } from '../../i18n/translate';
import type { ListMovementsDto } from './dto/list-movements.dto';
import type { LotRecipient } from './dto/lot-trace-response.dto';
import type { ReorderPointRow } from './dto/reorder-point-response.dto';
import type {
  StockCodeRow,
  StockLotRow,
} from './dto/stock-grouped-response.dto';
import type { Movement, MovementPeriod } from './dto/stock-response.dto';
import { itemName } from './item-name';
import type { MovementCard } from './movement-view';
import { REORDER_STATUS_WORDS } from './reorder-status';

/**
 * The variant's own name, in the inventory's, the movements' and the
 * reorder points'.
 */
const VARIANT = t({ id: 'exports.column.variant', defaultMessage: 'Variant' });

/** Coming, Left and the reorder point: Reorder's and Inventory's. */
const COMING = t({ id: 'exports.column.coming', defaultMessage: 'Coming' });
const POSITION = t({
  id: 'exports.column.position',
  defaultMessage: 'Left',
});
const REORDER_POINT = t({
  id: 'exports.column.reorderPoint',
  defaultMessage: 'Reorder point',
});

/** A lot's details, as a pile and a movement send them (ADR-094). */
interface LotDetails {
  lotExpiresAt: string | null;
  lotExpiry: LotExpiry | null;
  lotIsAssigned: boolean | null;
  lotSupplierLot: string | null;
}

/**
 * Supplier's lot, for a row's lot, null with none: the supplier's own lot
 * of a code made here, "Supplier's lot to add" until it is given, and
 * empty for a code printed by the supplier, which is its own (ADR-094, R5).
 */
function supplierLotColumn<T>(
  lotOf: (
    row: T,
  ) => Pick<LotDetails, 'lotSupplierLot' | 'lotIsAssigned'> | null,
): ExportColumn<T> {
  return {
    header: t({
      id: 'exports.column.supplierLot',
      defaultMessage: 'Supplier’s lot',
    }),
    value: (row, locale) => {
      const lot = lotOf(row);
      if (!lot) return null;
      if (lot.lotSupplierLot !== null) return lot.lotSupplierLot;
      return lot.lotIsAssigned
        ? translate(
            t({
              id: 'exports.value.supplierLotToAdd',
              defaultMessage: 'Supplier’s lot to add',
            }),
            locale,
          )
        : null;
    },
  };
}

/**
 * A lot's details beside its code, as the screen marks a lot not yet
 * finished (ADR-094, R5 and R9), for a row's lot, null with none: its
 * Supplier's lot; then Expiry, the day, "Expiry to add" where it is not
 * known yet, and empty for a lot that does not expire, as the glossary's
 * Expires is.
 */
function lotDetailColumns<T>(
  lotOf: (row: T) => LotDetails | null,
): ExportColumn<T>[] {
  return [supplierLotColumn(lotOf), expiryColumn(lotOf)];
}

/** Expiry alone, as lotDetailColumns says it; a count sheet's too. */
export function expiryColumn<T>(
  lotOf: (row: T) => Pick<LotDetails, 'lotExpiry' | 'lotExpiresAt'> | null,
): ExportColumn<T> {
  return {
    header: HEADERS.expiry,
    value: (row, locale) => {
      const lot = lotOf(row);
      if (!lot) return null;
      return lot.lotExpiry === 'unknown'
        ? translate(
            t({
              id: 'exports.value.expiryToAdd',
              defaultMessage: 'Expiry to add',
            }),
            locale,
          )
        : lot.lotExpiresAt;
    },
  };
}

/** A unit in the reader's words, "each", « unité », 个 (#473's 29). */
function unitInWords<T extends { unitOfMeasure: string }>(): ExportColumn<T> {
  return inWords(HEADERS.unit, UNIT_WORDS, (row) => row.unitOfMeasure);
}

/**
 * A row per code's export (ADR-093): each code's figures as its row shows
 * them, from the one read, its status and unit in the screen's words in
 * the reader's language (#473's 29); at one place chosen, that place's
 * (review 56).
 */
export function stockCodeColumns(here: boolean): ExportColumn<StockCodeRow>[] {
  return [
    { header: HEADERS.sku, value: (row) => row.sku },
    { header: HEADERS.item, value: (row) => row.productName },
    { header: VARIANT, value: (row) => row.variantName },
    // At one place chosen, what is there, as the screen's headers say
    // (20a): On hand and Expires first here, Free and Held every place's,
    // and no Not usable, which the screen leaves out there.
    here
      ? asQuantity(
          t({
            id: 'exports.column.onHandHere',
            defaultMessage: 'On hand here',
          }),
          (row) => row.here?.onHand,
        )
      : asQuantity(
          t({ id: 'exports.column.onHand', defaultMessage: 'On hand' }),
          (row) => row.onHand,
        ),
    ...(here
      ? []
      : [
          asQuantity(
            t({
              id: 'exports.column.notUsable',
              defaultMessage: 'Not usable',
            }),
            (row: StockCodeRow) => row.notUsable,
          ),
          // Its part on consignment beside it (ADR-099, amended, CS6a):
          // goods a store holds, the organization's until sold.
          asQuantity(
            t({
              id: 'exports.column.onConsignment',
              defaultMessage: 'On consignment',
            }),
            (row: StockCodeRow) => row.consignment,
          ),
        ]),
    asQuantity(
      here
        ? t({
            id: 'exports.column.freeEverywhere',
            defaultMessage: 'Free, every place',
          })
        : t({ id: 'exports.column.free', defaultMessage: 'Free' }),
      (row) => row.free,
    ),
    asQuantity(
      here
        ? t({
            id: 'exports.column.heldEverywhere',
            defaultMessage: 'Held, every place',
          })
        : t({ id: 'exports.column.held', defaultMessage: 'Held' }),
      (row) => row.held,
    ),
    asQuantity(
      t({ id: 'exports.column.short', defaultMessage: 'Short' }),
      (row) => row.short,
    ),
    asQuantity(COMING, (row) => row.coming),
    {
      header: t({
        id: 'exports.column.expectedDate',
        defaultMessage: 'Expected date',
      }),
      value: (row) => row.comingOn,
    },
    asQuantity(POSITION, (row) => row.position),
    asQuantity(REORDER_POINT, (row) => row.reorderPoint),
    inWords(HEADERS.status, REORDER_STATUS_WORDS, (row) => row.status),
    here
      ? {
          header: t({
            id: 'exports.column.expiresFirstHere',
            defaultMessage: 'Expires first here',
          }),
          value: (row) => row.here?.expiresFirst ?? null,
        }
      : {
          header: t({
            id: 'exports.column.expiresFirst',
            defaultMessage: 'Expires first',
          }),
          value: (row) => row.expiresFirst,
        },
    unitInWords(),
  ];
}

/**
 * The Lot view's export (ADR-093): a row per lot at each place, its place
 * named only for a reader who may see places (ADR-080), its unit in the
 * reader's words; beside the lot, its supplier's lot and its expiry, each
 * marked where it is still to add (ADR-094).
 */
export const STOCK_LOT_COLUMNS: ExportColumn<StockLotRow>[] = [
  { header: HEADERS.sku, value: (row) => row.sku },
  { header: HEADERS.item, value: (row) => row.productName },
  { header: VARIANT, value: (row) => row.variantName },
  { header: HEADERS.lot, value: (row) => row.lotCode },
  ...lotDetailColumns<StockLotRow>((row) => row),
  { header: HEADERS.location, value: (row) => row.locationName },
  asQuantity(HEADERS.quantity, (row) => row.quantity),
  unitInWords(),
];

/**
 * Why stock was received with no order, as the screen says it after the
 * reason, "Received: opening stock" (ADR-094, R11).
 */
const RECEIPT_DETAIL_WORDS: Record<ReceiptDetail, Translatable> = {
  opening: t({ id: 'stock.detail.opening', defaultMessage: 'opening stock' }),
  returned: t({ id: 'stock.detail.returned', defaultMessage: 'returned' }),
  sample: t({ id: 'stock.detail.sample', defaultMessage: 'a sample' }),
  other: t({ id: 'stock.detail.other', defaultMessage: 'other' }),
};

/**
 * What a correction says it was, chosen when the count is corrected, or a
 * voided shipment's goods back (#647), and why a receipt had no order, as
 * the screen says each after the reason; any other detail is written as
 * recorded, free text under its reason (ADR-023). A lot change reads as
 * its action instead (`LOT_CHANGE_WORDS`).
 */
const DETAIL_WORDS: Record<string, Translatable> = {
  miscount: t({ id: 'stock.detail.miscount', defaultMessage: 'miscount' }),
  damaged: t({ id: 'stock.detail.damaged', defaultMessage: 'damaged' }),
  expired: t({ id: 'stock.detail.expired', defaultMessage: 'expired' }),
  lost: t({ id: 'stock.detail.lost', defaultMessage: 'lost' }),
  found: t({ id: 'stock.detail.found', defaultMessage: 'found' }),
  [SHIPMENT_VOIDED]: t({
    id: 'stock.detail.shipmentVoided',
    defaultMessage: 'shipment voided',
  }),
  [SHIP_BACK_UNDONE]: t({
    id: 'stock.detail.shipBackUndone',
    defaultMessage: 'ship back undone',
  }),
  // A lent record's moves (ADR-099, R10), "Moved: lent", "Moved: taken
  // back", "Corrected: close undone", each naming the record as For.
  [LENT]: t({ id: 'stock.detail.lent', defaultMessage: 'lent' }),
  // A hand-over to a store, by its record's kind (ADR-099, amended, CS4a).
  [ON_CONSIGNMENT]: t({
    id: 'stock.detail.onConsignment',
    defaultMessage: 'on consignment',
  }),
  [TAKEN_BACK]: t({
    id: 'stock.detail.takenBack',
    defaultMessage: 'taken back',
  }),
  [HAND_OVER_UNDONE]: t({
    id: 'stock.detail.handOverUndone',
    defaultMessage: 'hand-over undone',
  }),
  [TAKE_BACK_UNDONE]: t({
    id: 'stock.detail.takeBackUndone',
    defaultMessage: 'take-back undone',
  }),
  [CLOSE_UNDONE]: t({
    id: 'stock.detail.closeUndone',
    defaultMessage: 'close undone',
  }),
  ...RECEIPT_DETAIL_WORDS,
};

/**
 * An end outside the warehouse, as the screen's From → to says it in grey
 * (ADR-093, 82a), so an export's From or To is never blank there.
 */
const OUTSIDE_WORDS = {
  supplier: t({ id: 'stock.end.supplier', defaultMessage: 'supplier' }),
  customer: t({ id: 'stock.end.customer', defaultMessage: 'customer' }),
  opening: t({ id: 'stock.end.opening', defaultMessage: 'opening stock' }),
  other: t({ id: 'stock.end.other', defaultMessage: 'other' }),
  run: t({ id: 'stock.end.run', defaultMessage: 'run' }),
  sample: t({ id: 'stock.end.sample', defaultMessage: 'sample' }),
  countedIn: t({ id: 'stock.end.countedIn', defaultMessage: 'counted in' }),
  countedOut: t({
    id: 'stock.end.countedOut',
    defaultMessage: 'counted out',
  }),
};

/**
 * Where a movement with no place at one end came from or went to, by its
 * reason, as the screen's `outsideEnd` reads it (ADR-023): a receipt from
 * a supplier, or by why it came with no order, opening stock, a customer
 * for stock brought back, or other (ADR-094, D3); a return or a voided
 * shipment from a customer, a run's output from the run, a correction
 * counted in; a shipment to a customer, a run's use to the run, a sample
 * to "sample" (125), a ship back to a supplier (ADR-098, R8), a
 * correction counted out.
 */
function outsideEnd(
  movement: Movement,
  side: 'from' | 'to',
): keyof typeof OUTSIDE_WORDS | null {
  if (side === 'from' ? movement.fromLocationId : movement.toLocationId) {
    return null;
  }
  switch (movement.reason) {
    case 'receipt':
      return receiptEnd(movement.reasonDetail);
    case 'shipment':
    case 'return':
      return 'customer';
    case 'production':
    case 'consumption':
      return 'run';
    case 'sample':
      return 'sample';
    case 'supplier_return':
      return 'supplier';
    case 'adjustment':
      return side === 'from' ? 'countedIn' : 'countedOut';
    default:
      return null;
  }
}

/**
 * A receipt's outside end by why it was received (ADR-094, D3): none, on
 * an order, or a sample, from a supplier; opening stock; stock a customer
 * brought back; or other. A detail this release does not know reads as a
 * supplier's, as every receipt did before.
 */
function receiptEnd(detail: string | null): keyof typeof OUTSIDE_WORDS {
  switch (detail) {
    case 'opening':
      return 'opening';
    case 'returned':
      return 'customer';
    case 'other':
      return 'other';
    default:
      return 'supplier';
  }
}

/**
 * The partner at this end, by name, as the reader may see it, at the end
 * the server says it is (#669's 56): whom a receipt came from, its From
 * (ADR-094, D3, amending ADR-093's 82a), the supplier a ship back went
 * to, its To (ADR-098, R8); null at any other end, a partner at neither
 * being whom the movement was for, which For names.
 */
function partnerAt(movement: Movement, side: 'from' | 'to'): string | null {
  return movement.recipient?.end === side ? movement.recipient.name : null;
}

/**
 * A lot change's action, by which it was (ADR-094, U1); null for any
 * other movement, and for a lot change's detail this release does not
 * know, which reads as its reason and detail.
 */
function lotChangeOf(movement: Movement): Translatable | null {
  const detail = movement.reasonDetail;
  return movement.reason === 'lot_change' &&
    detail !== null &&
    Object.hasOwn(LOT_CHANGE_WORDS, detail)
    ? LOT_CHANGE_WORDS[detail as keyof typeof LOT_CHANGE_WORDS]
    : null;
}

/** A stock card's first and last lines (88a), in its Reason column. */
const BALANCE_WORDS = {
  opening: t({
    id: 'exports.value.openingBalance',
    defaultMessage: 'Opening balance',
  }),
  closing: t({
    id: 'exports.value.closingBalance',
    defaultMessage: 'Closing balance',
  }),
};

/**
 * A move between two places counted in neither In nor Out, as one code
 * across every place reads it (85a): its quantity is the Moved column's
 * (118a, 114). So is a lot change, at one place too, but with its lot
 * chosen (ADR-094, R16).
 */
function movedInNeither(movement: Movement): boolean {
  return (
    (movement.reason === 'transfer' || movement.reason === 'lot_change') &&
    movement.quantityIn === null &&
    movement.quantityOut === null
  );
}

/**
 * A line of Movements' export (ADR-093, 87a and 88a): a movement, or a
 * date range's opening or closing balance, its first line and its last.
 */
export type MovementLine =
  | { movement: Movement }
  | {
      total: 'opening' | 'closing';
      /** The range's first day, or its last up to today; null when open. */
      day: string | null;
      period: MovementPeriod;
    };

/**
 * The export's lines, oldest first (87a): with a range's opening and
 * closing where the list keeps a balance (88a), the opening first, the
 * closing last with the range's In and Out beside it.
 */
export function movementLines(
  movements: Movement[],
  period: MovementPeriod | null,
  range: Pick<ListMovementsDto, 'from' | 'until'>,
  timeZone: string,
): MovementLine[] {
  if (period?.opening === null || period?.opening === undefined) {
    return movements.map((movement) => ({ movement }));
  }
  const today = todayIn(timeZone);
  // The range's last day is the one before `until`, which it excludes.
  const lastDay = range.until
    ? dayIn(timeZone, new Date(Date.parse(range.until) - 1))
    : today;
  return [
    {
      total: 'opening',
      day: range.from ? dayIn(timeZone, range.from) : null,
      period,
    },
    ...movements.map((movement) => ({ movement })),
    {
      total: 'closing',
      day: lastDay < today ? lastDay : today,
      period,
    },
  ];
}

/**
 * Movements' export (ADR-057, amended by ADR-093's 87a and 88a): the
 * screen's columns and words, one value to a column. When to the second
 * on the organization's clocks, its header naming the place its zone is
 * named for, "When (Vancouver time)", in Chinese by ICU's name for it,
 * "时间（温哥华时间）" (98a, 134b; ADR-072), a range's opening
 * and closing their days; beside Code, the code a row was recorded under
 * where it differs from today's, as the row's "was" (116); In, Out and
 * Balance for one code, In and Out for one code with a reason or for an
 * order, else Change, as the list reads (cardOf), the stock card's
 * Moved between Out and Balance, a move counted in neither's quantity
 * (118a, 114); after Reason, the reason's code, never translated (138b);
 * From and To, each place
 * by its whole path, only for a reader who may see places, else no such
 * columns (ADR-080; 96a); Lot, then To lot, the lot a lot change puts
 * the stock into; then the lot's supplier's lot and its expiry, each
 * marked where it is still to add, as the Lot view's (ADR-094); For,
 * the document, or the partner a sample
 * went to, by name, only as the reader may see it (55a; 125), a
 * receipt's partner being its From, never its For (ADR-094, D3); By with the person's email (ADR-063); the note last, as
 * typed (review 54).
 */
export function movementColumns(options: {
  card: MovementCard;
  places: boolean;
  timeZone: string;
  /** The reader's, for the place When's header names. */
  locale: Locale;
}): ExportColumn<MovementLine>[] {
  const { card, places, timeZone, locale } = options;
  const of =
    <T>(value: (movement: Movement) => T) =>
    (line: MovementLine) =>
      'movement' in line ? value(line.movement) : null;
  const IN = t({ id: 'exports.column.in', defaultMessage: 'In' });
  const OUT = t({ id: 'exports.column.out', defaultMessage: 'Out' });
  const REASON = t({ id: 'exports.column.reason', defaultMessage: 'Reason' });
  // The reason and a correction's detail in the screen's words, a code
  // with no word written as recorded (inWords).
  const reasonOf = inWords(
    REASON,
    MOVEMENT_REASON_WORDS,
    of((movement) => movement.reason),
  );
  const detailOf = inWords(
    REASON,
    DETAIL_WORDS,
    of((movement) => movement.reasonDetail),
  );
  // From or To: the place by its whole path, or an end outside the
  // warehouse in the screen's words, never blank there (82a).
  const endColumn = (
    header: Translatable,
    side: 'from' | 'to',
  ): ExportColumn<MovementLine> => {
    const outside = inWords(
      header,
      OUTSIDE_WORDS,
      of((movement) => outsideEnd(movement, side)),
    );
    const place = of(
      (movement) => placeInWords(movement, side) ?? partnerAt(movement, side),
    );
    return {
      header,
      value: (line, locale) => place(line) ?? outside.value(line, locale),
    };
  };

  const quantities: ExportColumn<MovementLine>[] = card.inOut
    ? [
        asQuantity(IN, (line) =>
          'movement' in line
            ? line.movement.quantityIn
            : line.total === 'closing'
              ? line.period.quantityIn
              : null,
        ),
        asQuantity(OUT, (line) =>
          'movement' in line
            ? line.movement.quantityOut
            : line.total === 'closing'
              ? line.period.quantityOut
              : null,
        ),
        ...(card.balance
          ? [
              // A move across every place, counted in neither In nor
              // Out, says how many moved here alone (118a, 114).
              asQuantity(
                t({ id: 'exports.column.moved', defaultMessage: 'Moved' }),
                of((movement) =>
                  movedInNeither(movement) ? movement.quantity : null,
                ),
              ),
              asQuantity(
                t({
                  id: 'exports.column.balance',
                  defaultMessage: 'Balance',
                }),
                (line: MovementLine) =>
                  'movement' in line
                    ? line.movement.balance
                    : line.period[line.total],
              ),
            ]
          : []),
      ]
    : [
        // The list's Change, the server's one sign (review 24): what came
        // in, what went out with its minus, a move counted as neither its
        // quantity alone.
        asQuantity(
          t({ id: 'exports.column.change', defaultMessage: 'Change' }),
          of((movement) => movement.change ?? movement.quantity),
        ),
      ];

  return [
    {
      header: t(
        { id: 'exports.column.whenIn', defaultMessage: 'When ({city} time)' },
        { city: zonePlaceIn(timeZone, locale) },
      ),
      value: (line) =>
        'movement' in line
          ? momentIn(timeZone, line.movement.createdAt)
          : line.day,
    },
    { header: HEADERS.sku, value: of((movement) => movement.currentSku) },
    {
      header: t({
        id: 'exports.column.recordedAs',
        defaultMessage: 'Recorded as',
      }),
      value: of((movement) =>
        movement.sku === movement.currentSku ? null : movement.sku,
      ),
    },
    {
      header: HEADERS.item,
      value: of((movement) =>
        itemName(movement.productName, movement.variantName),
      ),
    },
    ...quantities,
    inWords(
      HEADERS.unit,
      UNIT_WORDS,
      of((movement) => movement.unitOfMeasure),
    ),
    {
      header: REASON,
      value: (line, locale) => {
        if (!('movement' in line)) {
          return translate(BALANCE_WORDS[line.total], locale);
        }
        // A lot change as its action, "Moved to another lot", as the
        // screen reads it (ADR-094, U1).
        const action = lotChangeOf(line.movement);
        if (action) return translate(action, locale);
        const reason = reasonOf.value(line, locale);
        const detail = detailOf.value(line, locale);
        // As the screen writes it, "Corrected: found" (100a).
        return detail
          ? translate(
              t(
                {
                  id: 'stock.reasonDetail',
                  defaultMessage: '{reason}: {detail}',
                },
                { reason: String(reason), detail: String(detail) },
              ),
              locale,
            )
          : reason;
      },
    },
    // The reason's own code, never translated, so exports in two
    // languages can be put together (138b).
    {
      header: t({
        id: 'exports.column.reasonCode',
        defaultMessage: 'Reason code',
      }),
      value: of((movement) => movement.reason),
    },
    ...(places
      ? [
          endColumn(
            t({ id: 'exports.column.from', defaultMessage: 'From' }),
            'from',
          ),
          endColumn(t({ id: 'exports.column.to', defaultMessage: 'To' }), 'to'),
        ]
      : []),
    { header: HEADERS.lot, value: of((movement) => movement.lotCode) },
    // The lot a lot change puts the stock into, Lot being the one it
    // leaves, as the screen reads "LOT-A → LOT-B" (ADR-094); empty for
    // every other movement.
    {
      header: t({ id: 'exports.column.toLot', defaultMessage: 'To lot' }),
      value: of((movement) => movement.toLotCode),
    },
    ...lotDetailColumns<MovementLine>((line) =>
      'movement' in line && line.movement.lotId !== null ? line.movement : null,
    ),
    {
      header: t({ id: 'exports.column.for', defaultMessage: 'For' }),
      // The document, or a partner at neither end, a sample's; a
      // receipt's partner is its From (ADR-094, D3), a ship back's its To
      // (ADR-098, R8), as the server says (#669's 56).
      // A shipment Report sold made names its record beside its sale
      // (ADR-099, amended, R11).
      value: of((movement) =>
        movement.document?.reportedFrom
          ? `${movement.document.number} · ${movement.document.reportedFrom.number}`
          : (movement.document?.number ??
            (movement.recipient?.end === null
              ? movement.recipient.name
              : null)),
      ),
    },
    {
      header: t({ id: 'exports.column.by', defaultMessage: 'By' }),
      value: of((movement) => movement.actorName),
    },
    {
      header: t({ id: 'exports.column.email', defaultMessage: 'Email' }),
      value: of((movement) => movement.actorEmail),
    },
    {
      header: t({ id: 'exports.column.note', defaultMessage: 'Note' }),
      value: of((movement) => movement.note),
    },
  ];
}

/**
 * A movement's end as the screen names its place (57a): the places above
 * it, its warehouse first, then its own name with its code, "Main
 * warehouse › Zone A › Shelf A2 (A2)"; null for no place.
 */
function placeInWords(movement: Movement, side: 'from' | 'to'): string | null {
  const [path, name, code] =
    side === 'from'
      ? [
          movement.fromLocationPath,
          movement.fromLocationName,
          movement.fromLocationCode,
        ]
      : [
          movement.toLocationPath,
          movement.toLocationName,
          movement.toLocationCode,
        ];
  return pathInWords(path, name, code);
}

/** A place by its whole path, its code after its name; null unnamed. */
export function pathInWords(
  path: string[],
  name: string | null,
  code: string | null,
): string | null {
  if (name === null) return null;
  return [...path, code ? `${name} (${code})` : name].join(' › ');
}

/** Bought or made, as Reorder's rows and its dialog say it. */
const SOURCE_WORDS: Record<ReorderSource, Translatable> = {
  bought: t({ id: 'stock.source.bought', defaultMessage: 'Bought' }),
  made: t({ id: 'stock.source.made', defaultMessage: 'Made' }),
};

/** How much to order, each rule by its name in the dialog. */
const RULE_WORDS: Record<ReorderRule, Translatable> = {
  just_enough: t({
    id: 'stock.rule.justEnough',
    defaultMessage: 'Just enough',
  }),
  fixed: t({ id: 'stock.rule.fixed', defaultMessage: 'A fixed quantity' }),
  maximum: t({ id: 'stock.rule.maximum', defaultMessage: 'Up to a maximum' }),
};

/**
 * Reorder's export (ADR-085, ADR-057): each item with a point as the list
 * shows it, its status, bought or made, its rule and its unit in the
 * screen's words in the reader's language (ADR-093; #473's 29).
 */
export const REORDER_POINT_COLUMNS: ExportColumn<ReorderPointRow>[] = [
  { header: HEADERS.sku, value: (row) => row.sku },
  { header: HEADERS.item, value: (row) => row.productName },
  { header: VARIANT, value: (row) => row.variantName },
  inWords(HEADERS.status, REORDER_STATUS_WORDS, (row) => row.status),
  inWords(
    t({
      id: 'exports.column.boughtOrMade',
      defaultMessage: 'Bought or made',
    }),
    SOURCE_WORDS,
    (row) => row.source,
  ),
  asQuantity(
    t({ id: 'exports.column.usable', defaultMessage: 'Usable' }),
    (row) => row.usable,
  ),
  asQuantity(COMING, (row) => row.coming),
  asQuantity(
    t({
      id: 'exports.column.stillNeeded',
      defaultMessage: 'Still needed',
    }),
    (row) => row.stillNeeded,
  ),
  asQuantity(POSITION, (row) => row.position),
  asQuantity(REORDER_POINT, (row) => row.reorderPoint),
  inWords(
    t({
      id: 'exports.column.rule',
      defaultMessage: 'How much to order',
    }),
    RULE_WORDS,
    (row) => row.rule,
  ),
  asQuantity(
    t({
      id: 'exports.column.fixedQuantity',
      defaultMessage: 'Fixed quantity',
    }),
    (row) => row.fixedQuantity,
  ),
  asQuantity(
    t({ id: 'exports.column.maximum', defaultMessage: 'Maximum' }),
    (row) => row.maximumQuantity,
  ),
  asQuantity(
    t({ id: 'exports.column.inDraft', defaultMessage: 'In draft' }),
    (row) => row.inDraft,
  ),
  asQuantity(
    t({
      id: 'exports.column.suggestedOrder',
      defaultMessage: 'Suggested order',
    }),
    (row) => row.suggestion,
  ),
  unitInWords(),
];

/**
 * A lot's recall list, its trace's Who received it (ADR-044, amended;
 * #473's 17): each customer who received the lot, anything made from it
 * or any lot its stock moved into, the order, the lot it came through
 * with that lot's supplier's lot (ADR-094, R21), how much and the day it
 * first left, in the screen's words. A row with no recipient on record
 * says so, as the screen does.
 */
export const RECALL_COLUMNS: ExportColumn<LotRecipient>[] = [
  {
    header: t({ id: 'exports.column.who', defaultMessage: 'Who' }),
    value: (row, locale) =>
      row.partnerName ??
      translate(
        t({
          id: 'exports.value.noRecipient',
          defaultMessage: 'No recipient recorded',
        }),
        locale,
      ),
  },
  {
    header: t({ id: 'exports.column.order', defaultMessage: 'Order' }),
    value: (row, locale) =>
      row.orderNumber && row.isSampleOrder
        ? translate(
            t(
              {
                id: 'exports.value.sampleOrder',
                defaultMessage: '{reference} (sample)',
              },
              { reference: row.orderNumber },
            ),
            locale,
          )
        : row.orderNumber,
  },
  // Today's code first, so the file still sorts and matches by it, then
  // the code on the boxes where a correction changed it since the stock
  // left (ADR-094 amended, E3a): no column added.
  {
    header: HEADERS.lot,
    value: (row, locale) =>
      row.lotCodeThen
        ? translate(
            t(
              {
                id: 'exports.value.shippedAs',
                defaultMessage: '{code} (shipped as {codeThen})',
              },
              { code: row.lotCode, codeThen: row.lotCodeThen },
            ),
            locale,
          )
        : row.lotCode,
  },
  supplierLotColumn((row) => row),
  { header: HEADERS.sku, value: (row) => row.sku },
  asQuantity(
    t({ id: 'exports.column.shipped', defaultMessage: 'Shipped' }),
    (row) => row.shipped,
  ),
  asQuantity(
    t({ id: 'exports.column.sampled', defaultMessage: 'Sampled' }),
    (row) => row.sampled,
  ),
  asQuantity(
    t({ id: 'exports.column.returned', defaultMessage: 'Returned' }),
    (row) => row.returned,
  ),
  { header: HEADERS.date, value: (row) => row.leftOn },
];
