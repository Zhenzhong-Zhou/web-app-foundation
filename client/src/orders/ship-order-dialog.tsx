import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Link,
  ListItemText,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  Fragment,
  type ReactNode,
  type SubmitEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type {
  Location,
  OrderDetail,
  OrderLine,
  PrintedLot,
  ShipFromLine,
  ShipFromPlace,
  ShipFromPlaces,
  ShipmentPlan,
  ShipmentPlanLine,
  ShipmentPlanLot,
  ShippedCounts,
  ShippedEnvelope,
} from '../api/types.gen';
import { useAuth } from '../auth/use-auth';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { listNameParts } from '../i18n/list-names';
import { LotPickTable } from '../inventory/lot-pick-table';
import { LotTaken } from '../inventory/lot-taken';
import { movementsPath } from '../inventory/movements-path';
import { PlacePath } from '../inventory/place-path';
import { placeName } from '../inventory/stock-places';
import { api, ApiError, hasCode } from '../lib/api';
import {
  displayQuantity,
  formatQuantity,
  formatWhen,
  groupedNumberMessage,
  nameAndCode,
  SEPARATOR,
  toApiDecimal,
} from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { organizationDayOf } from '../lib/time-zone';
import { type Question, useDebouncedRead } from '../lib/use-debounced-read';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { leavesOf } from '../locations/tree';
import { displayWithUnit } from '../products/units';
import { rem } from '../theme/rem';
import { PickingNote } from './pick-list';
import {
  canShipAt,
  placesAbove,
  placesOffered,
  startingPlace,
} from './ship-from';
import {
  refusedName,
  type SignedNameField,
  type SignedNames,
} from './signed-names';
import { SignedNamesFields } from './signed-names-fields';
import { usePrintPickList } from './use-print-pick-list';

/**
 * A quantity of nothing, recognised as text rather than parsed: "", "0",
 * "0.00", or "0,00" as French writes it. Quantities stay strings end to end
 * (ADR-025), so zero is a shape, not a number compared against 0.
 */
function isNothing(quantity: string): boolean {
  return /^\s*0*([.,]0*)?\s*$/.test(quantity);
}

/**
 * Which verb a quantity takes, "1 is" or "162 are" (review 5): exactly one
 * recognised as text, as isNothing does, never parsed (ADR-025).
 */
function countOf(quantity: string): 'one' | 'other' {
  return /^\s*0*1([.,]0*)?\s*$/.test(quantity) ? 'one' : 'other';
}

/** A lot at its shelf, as Choose lots keys what is typed for it. */
function pickKey(lot: Pick<ShipmentPlanLot, 'lotId' | 'locationId'>): string {
  return `${lot.lotId} ${lot.locationId}`;
}

/**
 * The lots a line will take whose expiry is not known yet (ADR-094, D2):
 * those the plan takes, those the pick list printed where Ship follows it,
 * or those given a quantity once lots are chosen.
 */
function expiryToAdd(
  entry: ShipmentPlanLine | undefined,
  picking: Record<string, string> | undefined,
  followed: PrintedLot[],
): Pick<ShipmentPlanLot, 'lotId' | 'locationId' | 'code'>[] {
  if (!entry?.tracksLots) return [];
  if (!picking && followed.length > 0) {
    return followed.filter((lot) => lot.expiry === 'unknown');
  }
  return entry.lots.filter(
    (lot) =>
      lot.expiry === 'unknown' &&
      (picking ? !isNothing(picking[pickKey(lot)] ?? '') : lot.taken),
  );
}

/**
 * Ships a sales order, or part of it, as one shipment (ADR-041).
 *
 * Ship from offers only the places that hold what the order still has to
 * ship, each by its path with how much of each line it can ship, the one
 * that ships the most first and chosen already (ADR-097, R5, S14): a whole
 * site among them, whose lots each leave their own shelf (R4). Each line
 * is filled with what can ship from there, and an amber line says why the
 * rest cannot before Ship is pressed (#156): held for other orders,
 * expired, or not there. Changing Ship from fills them again.
 *
 * What does go leaves together or not at all: the server refuses the
 * whole shipment if any line cannot be covered, rather than recording half
 * a box as sent. Clearing a quantity, or setting it to 0, leaves that line
 * for a later shipment.
 *
 * Lots are previewed per line, earliest expiry first and oldest first where
 * nothing expires, each with its shelf, and can be replaced for a line with
 * Choose lots, where an expired lot is listed and takes nothing (R3). The
 * preview is advice: the server allocates again at ship time against the
 * shelf as it is then.
 *
 * Where the order's latest pick list was printed from the place chosen,
 * which Ship from then starts at, each line it lists takes its printed
 * lots, "Lots as on Print 2" (R8), and is filled with what the print
 * lists, from the same read (S17a, S20a): more that can ship now is said
 * in a plain line, and another quantity typed is said at its line, both
 * before Ship, so nothing is refused after it for the quantity. A lot
 * that has left its shelf or expired since is named with the gap, in
 * amber, and Ship, refused for it, gives focus to that line's Choose
 * lots. Print pick list prints from the place chosen, and the lines
 * follow the new print.
 *
 * Where the organization ships from a printed list (R14), the dialog reads
 * it from Ship from's read and compares nothing itself: with no list from
 * the place chosen, a plain line says so, Print pick list is the main
 * button and has the focus, and Ship is off until it is printed; a line
 * the list does not cover is named in amber under it, with both ways on,
 * print again or clear its quantity, and Ship is off while it has one.
 *
 * Where the shipment follows a list and may differ from it (R15), Why it
 * differs asks why, the server alone deciding whether it does: a covered
 * line whose quantity is not the print's, or whose lots were chosen by
 * hand, or, while no list is needed, a line the list does not cover with
 * a quantity. The preview does not receive the lots chosen, so these
 * three signs show it, and the server's refusal for a missing reason
 * shows it too, with the focus there. A printed lot short on its shelf
 * links to its movements since the print, in a new tab, so what is typed
 * here stays.
 *
 * Where it follows a list, Picked by and Checked by take the names signed
 * on it (R16), each empty, a button beside each filling in the signed-in
 * person's own; Ship from's read says which the organization requires,
 * and the server's refusal is said under its field.
 */
export function ShipOrderDialog({
  open,
  order,
  locations,
  onClose,
  onShipped,
  onPrinted,
}: {
  open: boolean;
  order: OrderDetail;
  /**
   * Every place, the tree as GET /locations sends it: which place is
   * inside which (S14), and how many hold none of the order.
   */
  locations: Location[];
  onClose: () => void;
  /** With the shipment made, which the page shows on its Shipments tab. */
  onShipped: (
    shipmentId: string,
    counts: ShippedCounts,
  ) => Promise<void> | void;
  /** A pick list printed from here, for the page to read it again. */
  onPrinted: () => Promise<void> | void;
}) {
  const intl = useIntl();
  // Set when a quantity is typed with a thousands separator (ADR-054).
  const [numberError, setNumberError] = useState<string | null>(null);
  const outstanding = order.lines.filter(
    (line) => !line.isComplete && !line.isClosedShort,
  );

  // Ship from's read (ADR-097, R5): the places that hold the order, the
  // one that ships the most first, and what each can ship of each line.
  const read = useResource<ShipFromPlaces>(
    open ? `/orders/${order.id}/shipments/places` : null,
  );
  const above = useMemo(() => placesAbove(locations), [locations]);
  // The place the latest pick list was printed from, which Ship follows.
  const printedFrom = order.pickList?.locationId ?? null;
  const places = useMemo(
    () =>
      read.data ? placesOffered(read.data.places, above, printedFrom) : [],
    [read.data, above, printedFrom],
  );
  // The customer's minimum shelf life, which picking keeps to (2a).
  const minDaysLeft = read.data?.minDaysLeft ?? null;
  // The organization ships from a printed pick list (R14).
  const needsList = read.data?.shipNeedsPickList ?? false;
  const readingPlaces = open && read.data === null && read.failure === null;
  const greyPlaces = useDelayedFlag(readingPlaces);
  // Of the places stock may sit in, those that hold none of the order.
  const unlisted = read.data
    ? leavesOf(locations).filter(
        (place) =>
          place.isAvailable &&
          place.isActive &&
          !read.data!.places.some((held) => held.locationId === place.id),
      ).length
    : 0;

  const [chosen, setChosen] = useState<string | null>(null);
  const from =
    places.find((place) => place.locationId === chosen) ??
    startingPlace(places, printedFrom);
  const fromLocationId = from?.locationId ?? '';
  // Whether the latest list was printed from here: the read says, for
  // each line at that place alone, whether it covers it (R14).
  const listHere = !!from?.lines.some((line) => line.covered !== undefined);
  // The list Ship needs, not printed from here: printing it comes first.
  const printFirst = needsList && from !== null && !listHere;
  // Set once Ship from is changed, for the line that says what that did.
  const [changed, setChanged] = useState(false);

  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTracking] = useState('');
  const [note, setNote] = useState('');
  // Why the shipment differs from the list it follows (R15).
  const [why, setWhy] = useState('');
  // The names signed on the list it follows (R16): empty, never filled
  // in beforehand.
  const [names, setNames] = useState<SignedNames>({
    pickedBy: '',
    checkedBy: '',
  });
  /** Set by a refusal of a name: that field takes the focus once shown. */
  const focusName = useRef<SignedNameField | null>(null);
  const { session } = useAuth();
  /** Set by its refusal: Why it differs takes the focus once shown. */
  const focusWhy = useRef(false);
  // What was typed into a line's Ship, since Ship from was last chosen;
  // a line not typed into ships what can ship from there.
  const [typed, setTyped] = useState<Record<string, string>>({});

  /** Hand-picked quantities per line, keyed by lot and shelf. */
  const [picks, setPicks] = useState<Record<string, Record<string, string>>>(
    {},
  );
  /** The line whose lots are being chosen, and what is typed so far. */
  const [choosing, setChoosing] = useState<{
    lineId: string;
    draft: Record<string, string>;
  } | null>(null);
  /** The line whose Choose lots takes focus once its table closes. */
  const backTo = useRef<string | null>(null);
  /** Set by a refusal naming a line: its Ship field takes the focus. */
  const focusLine = useRef<string | null>(null);
  /** Set by a refusal no field holds: the alert takes the focus. */
  const focusAlert = useRef(false);

  const { submitting, error, errorCode, errorDetails, reset, submit } =
    useSubmit<ShippedEnvelope>(async ({ shipment, counts }) => {
      close();
      // The page says what left, from its Shipments tab.
      await onShipped(shipment.id, counts);
    });
  // It differs, and the organization needs a reason (R15): said at the
  // field, with the focus there.
  const whyRefused = hasCode(errorCode, 'pick_list_reason_needed');
  // A name the organization requires, or the same name twice (R16).
  const nameRefused = refusedName(errorCode);
  // A refusal naming a line (R8, R14) is said under that line, at its
  // field, never only above the form, out of sight of Ship.
  const refusedLineId =
    typeof errorDetails?.lineId === 'string' ? errorDetails.lineId : null;
  const lineRefused =
    !numberError &&
    !!error &&
    outstanding.some((line) => line.id === refusedLineId);

  function figuresOf(line: OrderLine): ShipFromLine | undefined {
    return from?.lines.find((entry) => entry.lineId === line.id);
  }

  /**
   * A line the list Ship needs from here does not cover (R14): not on
   * it, or shipped since it was printed, by the read's own flag.
   */
  function offList(line: OrderLine): boolean {
    return needsList && listHere && figuresOf(line)?.covered !== true;
  }

  /** A line the latest list from here covers, by the read's own flag. */
  function onList(line: OrderLine): boolean {
    return listHere && figuresOf(line)?.covered === true;
  }

  function quantityOf(line: OrderLine): string {
    const figures = figuresOf(line);
    // Shown the reader's way, 6,0000 in French, and read back the same:
    // what the print lists where Ship follows one that covers the line,
    // which Ship takes as printed (S17a, S20a), else what can ship.
    return (
      typed[line.id] ??
      formatQuantity(figures?.printed ?? figures?.canShip ?? '0.0000')
    );
  }

  const sending = outstanding.filter((line) => !isNothing(quantityOf(line)));

  // What the preview asks about, in the API's form. Nothing while a
  // quantity holds a thousands separator: there is nothing sound to preview.
  const asSent = sending.map((line) => ({
    lineId: line.id,
    quantity: toApiDecimal(quantityOf(line)),
  }));
  const sound = asSent.every((line) => line.quantity !== null);
  const asking = !!fromLocationId && asSent.length > 0 && sound;

  // Asked again by Try again, which keeps what was typed.
  const [attempt, setAttempt] = useState(0);

  // Previewed after a short pause, so typing "120" asks once, not three
  // times. The last answer stays while the next is asked, for its place
  // only: a different place is a different plan.
  const checked = useDebouncedRead<
    ShipmentPlan,
    Question & { fromLocationId: string; attempt: number }
  >(
    open && asking
      ? {
          path: `/orders/${order.id}/shipments/preview`,
          body: JSON.stringify({ fromLocationId, lines: asSent }),
          fromLocationId,
          attempt,
        }
      : null,
  );
  const shelf =
    checked?.question.fromLocationId === fromLocationId ? checked : null;
  const plan = shelf?.value?.lines ?? null;
  // The pick list Ship follows from this place, where one was printed
  // from it (ADR-097, R8).
  const following = shelf?.value?.pickList ?? null;
  // No answer yet for this place: its lots show grey, and Ship waits.
  const lotsPending = asking && (!shelf || shelf.question.attempt !== attempt);
  const planFailure =
    shelf && !shelf.value && shelf.question.attempt === attempt
      ? shelf.failure
      : null;

  function close() {
    setNumberError(null);
    reset();
    onClose();
  }

  function planFor(line: OrderLine): ShipmentPlanLine | undefined {
    return plan?.find((entry) => entry.lineId === line.id);
  }

  // Following a list, where it may differ from it (R15): a covered line
  // not at the print's quantity or with lots chosen by hand, or a line
  // the list does not cover, which ships only while no list is needed
  // (R14). The server decides; these only ask.
  const followsList = sending.some(onList);
  const mayDiffer =
    followsList &&
    sending.some((line) =>
      onList(line)
        ? planFor(line)?.asPrinted === false || !!picks[line.id]
        : !needsList,
    );
  const asksWhy = mayDiffer || whyRefused;

  /**
   * The lots a line will take that have fewer days left than the
   * customer needs (2a): chosen by hand, in its table or kept, or else
   * printed where Ship follows a print. Allowed, as a person picked them,
   * and each said once in amber (ADR-097, A8).
   */
  function chosenShortDated(
    entry: ShipmentPlanLine,
  ): Pick<ShipmentPlanLot, 'lotId' | 'code'>[] {
    const chosenNow =
      choosing?.lineId === entry.lineId ? choosing.draft : picks[entry.lineId];
    if (!chosenNow) {
      const printed = followedOf(entry.lineId).filter((lot) => lot.shortDated);
      return printed.filter(
        (lot, index) =>
          printed.findIndex((each) => each.lotId === lot.lotId) === index,
      );
    }
    const chosen = entry.lots.filter(
      (lot) => lot.shortDated && !isNothing(chosenNow[pickKey(lot)] ?? ''),
    );
    return chosen.filter(
      (lot, index) =>
        chosen.findIndex((each) => each.lotId === lot.lotId) === index,
    );
  }

  /**
   * The printed lots a line takes, where Ship follows a print that lists
   * it and no lots were chosen for it; none otherwise.
   */
  function followedOf(lineId: string): PrintedLot[] {
    if (!following || picks[lineId]) return [];
    const entry = plan?.find((each) => each.lineId === lineId);
    // Another quantity than the print's takes none of its lots: Ship
    // would refuse them, so they are not shown (review 3).
    if (entry?.asPrinted === false) return [];
    return entry?.printed ?? [];
  }

  // Printed from here: each line follows the new print, filled with what
  // it lists. Ship from's figures and the page's order are read again
  // first, so the quantities change once, to the print's (S20a).
  const pickList = usePrintPickList(order.id, async () => {
    await Promise.all([read.reload(), onPrinted()]);
    setTyped({});
    setPicks({});
    setChoosing(null);
    setAttempt((count) => count + 1);
  });

  function setQuantity(lineId: string, value: string) {
    setTyped((current) => ({ ...current, [lineId]: value }));

    // A pick was for the old quantity and would no longer add up.
    setPicks((current) => {
      const next = { ...current };
      delete next[lineId];
      return next;
    });
    if (choosing?.lineId === lineId) setChoosing(null);
  }

  function chooseFrom(locationId: string) {
    // A different place is a different plan: what it can ship fills each
    // line again, and lots chosen elsewhere are dropped.
    setChosen(locationId);
    setTyped({});
    setPicks({});
    setChoosing(null);
    setChanged(true);
  }

  function startChoosing(entry: ShipmentPlanLine) {
    const kept = picks[entry.lineId];
    const followed = followedOf(entry.lineId);
    setChoosing({
      lineId: entry.lineId,
      draft:
        kept ??
        // As printed, each lot at what its shelf still holds of it, an
        // expired one at nothing; else as the plan takes them, for
        // another quantity than the print's too (review 3).
        (followed.length > 0
          ? Object.fromEntries(
              followed
                .filter((lot) => !lot.expired)
                .map((lot) => [
                  pickKey(lot),
                  formatQuantity(lot.shortBy ? lot.onHand : lot.quantity),
                ]),
            )
          : Object.fromEntries(
              entry.lots.map((lot) => [
                pickKey(lot),
                lot.taken ? formatQuantity(lot.take) : '',
              ]),
            )),
    });
  }

  /** Back from the table, its lots kept or not, focus on Choose lots. */
  function stopChoosing(keep: boolean) {
    if (!choosing) return;
    if (keep) {
      setPicks((current) => ({
        ...current,
        [choosing.lineId]: choosing.draft,
      }));
    }
    backTo.current = choosing.lineId;
    setChoosing(null);
  }

  function dropPicks(lineId: string) {
    setPicks((current) => {
      const next = { ...current };
      delete next[lineId];
      return next;
    });
  }

  /** What is typed for a line's lots: the open table's, else those kept. */
  function pickingOf(lineId: string): Record<string, string> | undefined {
    return choosing?.lineId === lineId ? choosing.draft : picks[lineId];
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    // Every number in the API's form: the language's decimal comma made a
    // point, a thousands separator refused rather than guessed (ADR-054).
    // Each lot names its shelf, so one on two shelves of a site leaves the
    // one chosen (S3).
    const lines = sending.map((line) => {
      const byLot = pickingOf(line.id);
      const lots = byLot
        ? Object.entries(byLot)
            .filter(([, quantity]) => !isNothing(quantity))
            .map(([key, quantity]) => {
              const [lotId, locationId] = key.split(' ');
              return { lotId, locationId, quantity: toApiDecimal(quantity) };
            })
        : [];

      return {
        lineId: line.id,
        quantity: toApiDecimal(quantityOf(line)),
        lots,
      };
    });

    if (
      lines.some(
        (line) =>
          line.quantity === null ||
          line.lots.some((lot) => lot.quantity === null),
      )
    ) {
      setNumberError(groupedNumberMessage());
      return;
    }
    setNumberError(null);

    void submit(async () => {
      try {
        return await api<ShippedEnvelope>(`/orders/${order.id}/shipments`, {
          method: 'POST',
          body: JSON.stringify({
            fromLocationId,
            carrier: carrier.trim() || undefined,
            trackingNumber: trackingNumber.trim() || undefined,
            note: note.trim() || undefined,
            differsReason: (asksWhy && why.trim()) || undefined,
            // Kept by the server only where it follows a list (R16).
            pickedBy: (followsList && names.pickedBy.trim()) || undefined,
            checkedBy: (followsList && names.checkedBy.trim()) || undefined,
            lines: lines.map((line) => ({
              lineId: line.lineId,
              quantity: line.quantity,
              lots: line.lots.length > 0 ? line.lots : undefined,
            })),
          }),
        });
      } catch (caught) {
        // The shelf changed since the print (R8): its line's lots read
        // again, with the gap in amber, and focus on its Choose lots.
        if (
          caught instanceof ApiError &&
          hasCode(caught.code ?? null, 'pick_list_changed') &&
          caught.details?.lineId
        ) {
          backTo.current = caught.details.lineId;
          setAttempt((count) => count + 1);
        }
        // It differs from the list, and needs a reason (R15): asked at
        // its field, which takes the focus.
        if (
          caught instanceof ApiError &&
          hasCode(caught.code ?? null, 'pick_list_reason_needed')
        ) {
          focusWhy.current = true;
        }
        // A name refused (R16): said at its field, which takes the focus.
        if (caught instanceof ApiError) {
          focusName.current = refusedName(caught.code ?? null);
        }
        // Any other refusal naming a line: said under it, its Ship field
        // taking the focus; one naming none, the alert above the form,
        // brought into view with the focus (design-language.md,
        // "Refusals at their field").
        const lineId =
          caught instanceof ApiError &&
          typeof caught.details?.lineId === 'string'
            ? caught.details.lineId
            : null;
        const atField =
          caught instanceof ApiError &&
          (hasCode(caught.code ?? null, 'pick_list_reason_needed') ||
            refusedName(caught.code ?? null) !== null);
        if (
          lineId &&
          !(
            caught instanceof ApiError &&
            hasCode(caught.code ?? null, 'pick_list_changed')
          )
        ) {
          focusLine.current = lineId;
        }
        focusAlert.current = !lineId && !atField;
        // The list Ship needs changed since the read (R14): read it
        // again, so the dialog says which line and what to do.
        if (
          caught instanceof ApiError &&
          hasCode(caught.code ?? null, 'pick_list_needed')
        ) {
          void read.reload();
        }
        throw caught;
      }
    });
  }

  /** A place's own name, with its code: "Shelf 1-A". */
  function ownName(place: ShipFromPlace): string {
    return nameAndCode(place.locationName, place.locationCode);
  }

  /** A place as Ship from writes it: its path, and a whole site's kind. */
  function placeLabel(place: ShipFromPlace): string {
    const path = placeName(place);
    return place.hasPlacesInside
      ? intl.formatMessage(
          {
            id: 'orders.ship.wholePlace',
            defaultMessage:
              '{place} · {type, select, site {whole site} zone {whole zone} aisle {whole aisle} other {every place inside}}',
          },
          { place: path, type: place.type },
        )
      : path;
  }

  /** What a place can ship of each line, as its choice says it. */
  function placeFigures(place: ShipFromPlace): string {
    const shipping = outstanding.flatMap((line) => {
      const figures = place.lines.find((entry) => entry.lineId === line.id);
      return figures && !isNothing(figures.canShip)
        ? [
            intl.formatMessage(
              {
                id: 'orders.ship.placeLine',
                defaultMessage: '{item} {canShip} of {outstanding}',
              },
              {
                item: line.description,
                canShip: displayQuantity(figures.canShip),
                outstanding: displayQuantity(figures.outstanding),
              },
            ),
          ]
        : [];
    });
    return shipping.length > 0
      ? shipping.join(SEPARATOR)
      : intl.formatMessage({
          id: 'orders.ship.placeNothing',
          defaultMessage: 'Nothing here can ship now',
        });
  }

  /**
   * Where a line's rest is, when Ship from is inside a place that ships
   * more of it (the board's "Shelf 1-A holds 200 of the 338"): that place,
   * the first above it that does, and the exact places inside it that hold
   * the rest. Null when none above ships more.
   */
  function restAbove(line: OrderLine) {
    if (!from) return null;
    const own = canShipAt(from, line.id);
    const ancestors = above(from.locationId);
    const better = places.find(
      (place) =>
        ancestors.includes(place.locationId) &&
        canShipAt(place, line.id) !== own,
    );
    if (!better) return null;
    const others = places
      .filter(
        (place) =>
          place !== from &&
          !place.hasPlacesInside &&
          above(place.locationId).includes(better.locationId) &&
          !isNothing(canShipAt(place, line.id)),
      )
      .map(ownName);
    return others.length > 0 ? { better, others } : null;
  }

  /**
   * The amber line under a line that cannot ship whole from here, saying
   * why before Ship (R5, #156); null when all of it can.
   */
  function whyNot(line: OrderLine): ReactNode {
    const where = (
      <Link
        component={RouterLink}
        to={`/items/${line.productId}#stock`}
        state={OFFER_BACK}
        underline="always"
      >
        {intl.formatMessage({
          id: 'orders.ship.seeWhere',
          defaultMessage: 'See where it stands',
        })}
      </Link>
    );
    const figures = figuresOf(line);

    if (!figures) {
      return (
        <>
          {intl.formatMessage(
            {
              id: 'orders.ship.nowhere',
              defaultMessage:
                'Nothing of {item} can ship: no place marked available holds any of it.',
            },
            { item: line.description },
          )}{' '}
          {where}
        </>
      );
    }
    if (figures.canShip === figures.outstanding) return null;

    // Each reason said only where there is one: "none" leaves it out.
    const said = (quantity: string) =>
      isNothing(quantity) ? 'none' : displayQuantity(quantity);
    const rest = from ? restAbove(line) : null;
    // What has expired here, by the lots it is in (review 5).
    const expired = {
      expired: said(figures.expired),
      expiredCount: countOf(figures.expired),
      lots: listNameParts(
        intl,
        figures.expiredLots,
        { type: 'conjunction' },
        (code) => <Reference key={code}>{code}</Reference>,
      ),
      lotCount: figures.expiredLots.length,
    };

    const reasons = {
      item: line.description,
      held: said(figures.heldForOthers),
      heldCount: countOf(figures.heldForOthers),
      notHere: said(figures.notHere),
      notHereCount: countOf(figures.notHere),
      ...expired,
      // Short of the customer's minimum shelf life (2a).
      short: said(figures.shortDated),
      shortCount: countOf(figures.shortDated),
      days: minDaysLeft,
    };
    if (isNothing(figures.canShip)) {
      // Why nothing can ship here first, then the place that ships it
      // all, where there is one (review 40).
      return (
        <>
          {intl.formatMessage(
            {
              id: 'orders.ship.nothingHere',
              defaultMessage:
                'Nothing of {item} can ship from here.{held, select, none {} other { {held} {heldCount, select, one {is} other {are}} held for other orders.}}{notHere, select, none {} other { {notHere} {notHereCount, select, one {is} other {are}} not in stock here.}}{expired, select, none {} other { {expired} of {lotCount, plural, one {lot} other {lots}} {lots} here {expiredCount, select, one {has} other {have}} expired.}}{short, select, none {} other { Customer needs {days, plural, one {# day} other {# days}} left: {short} here {shortCount, select, one {has} other {have}} fewer.}}',
            },
            reasons,
          )}{' '}
          {rest && (
            <>
              {intl.formatMessage(
                {
                  id: 'orders.ship.restAboveAll',
                  defaultMessage:
                    'Choose {better} to ship all {most} from {others}.',
                },
                {
                  better: ownName(rest.better),
                  most: displayQuantity(canShipAt(rest.better, line.id)),
                  others: intl.formatList(rest.others, { type: 'conjunction' }),
                },
              )}{' '}
            </>
          )}
          {where}
        </>
      );
    }
    if (rest && from) {
      return intl.formatMessage(
        {
          id: 'orders.ship.restAbove',
          defaultMessage:
            '{place} can ship {canShip} of the {most}. Choose {better} to take the rest from {others}.{expired, select, none {} other { {expired} of {lotCount, plural, one {lot} other {lots}} {lots} here {expiredCount, select, one {has} other {have}} expired.}}',
        },
        {
          place: ownName(from),
          canShip: displayQuantity(figures.canShip),
          most: displayQuantity(canShipAt(rest.better, line.id)),
          better: ownName(rest.better),
          others: intl.formatList(rest.others, { type: 'conjunction' }),
          ...expired,
        },
      );
    }
    return intl.formatMessage(
      {
        id: 'orders.ship.canShipNow',
        defaultMessage:
          '{canShip} of {item} can ship now.{held, select, none {} other { {held} {heldCount, select, one {is} other {are}} held for other orders.}}{notHere, select, none {} other { {notHere} {notHereCount, select, one {is} other {are}} not in stock here.}}{expired, select, none {} other { {expired} of {lotCount, plural, one {lot} other {lots}} {lots} here {expiredCount, select, one {has} other {have}} expired.}}{short, select, none {} other { Customer needs {days, plural, one {# day} other {# days}} left: {short} here {shortCount, select, one {has} other {have}} fewer.}} The rest stays on the order for a later shipment.',
      },
      { ...reasons, canShip: displayQuantity(figures.canShip) },
    );
  }

  /**
   * The lots a line will take, each with its shelf from a whole site: those
   * chosen, those printed where Ship follows a print, or the plan's.
   */
  function lotsTaken(entry: ShipmentPlanLine): ReactNode {
    const kept = picks[entry.lineId];
    const followed = followedOf(entry.lineId);
    const taking = kept
      ? entry.lots.flatMap((lot) => {
          const quantity = kept[pickKey(lot)] ?? '';
          return isNothing(quantity)
            ? []
            : [{ ...lot, take: toApiDecimal(quantity) ?? quantity }];
        })
      : followed.length > 0
        ? followed.map((lot) => ({ ...lot, take: lot.quantity }))
        : entry.lots.filter((lot) => lot.taken);

    // Another quantity than the print's: its lots are chosen, and Choose
    // lots opens with the plan's for it (review 3).
    if (!kept && entry.asPrinted === false) {
      return intl.formatMessage(
        {
          id: 'orders.ship.chooseLotsFor',
          defaultMessage: 'Choose lots for {quantity}.',
        },
        { quantity: displayQuantity(entry.quantity) },
      );
    }
    if (taking.length === 0) {
      return intl.formatMessage({
        id: 'orders.ship.noLots',
        defaultMessage: 'No lots of this at the chosen location.',
      });
    }
    return taking.map((lot, index) => (
      <Fragment key={pickKey(lot)}>
        {index > 0 && SEPARATOR}
        {from?.hasPlacesInside && lot.locationName ? (
          intl.formatMessage(
            {
              id: 'orders.ship.lotOnShelf',
              defaultMessage: '{lot} from {shelf}',
            },
            {
              lot: <LotTaken lot={lot} />,
              shelf: nameAndCode(lot.locationName, lot.locationCode),
            },
          )
        ) : (
          <LotTaken lot={lot} />
        )}
      </Fragment>
    ));
  }

  const nothingAnywhere = read.data !== null && places.length === 0;
  const nothingHere =
    from !== null &&
    outstanding.every((line) => isNothing(figuresOf(line)?.canShip ?? ''));
  const lotsError =
    planFailure === null
      ? null
      : planFailure instanceof ApiError
        ? planFailure.message
        : intl.formatMessage({
            id: 'orders.ship.lotsFailed',
            defaultMessage: 'The lots could not be read. Nothing was shipped.',
          });

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'orders.lines.ship',
            defaultMessage: 'Ship',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {(numberError ??
              (whyRefused || (nameRefused && from && followsList) || lineRefused
                ? null
                : error)) && (
              <Box
                tabIndex={-1}
                ref={(box: HTMLDivElement | null) => {
                  // A refusal no field holds: in view, with the focus.
                  if (box && focusAlert.current) {
                    focusAlert.current = false;
                    box.focus();
                  }
                }}
              >
                <FormError message={(numberError ?? error)!} />
              </Box>
            )}

            {/* For whoever picks it (ADR-097, R7). */}
            {order.pickingNote && (
              <Alert severity="info" icon={false} role="note">
                <PickingNote note={order.pickingNote} />
              </Alert>
            )}

            {read.failure !== null && (
              <Alert
                severity="error"
                action={
                  <Button
                    variant="text"
                    color="inherit"
                    onClick={() => void read.reload()}
                  >
                    {intl.formatMessage({
                      id: 'common.tryAgain',
                      defaultMessage: 'Try again',
                    })}
                  </Button>
                }
              >
                {read.failure instanceof ApiError
                  ? read.error
                  : intl.formatMessage({
                      id: 'orders.ship.placesFailed',
                      defaultMessage:
                        'The places that hold this order could not be read. Nothing was shipped.',
                    })}
              </Alert>
            )}

            {/* Grey bars until the places arrive, Ship off meanwhile. */}
            {readingPlaces &&
              greyPlaces &&
              [0, 1, 2].map((bar) => (
                <Skeleton key={bar} variant="rounded" height={rem(48)} />
              ))}

            {nothingAnywhere && (
              <Alert severity="warning">
                {intl.formatMessage({
                  id: 'orders.ship.nothingAnywhere',
                  defaultMessage:
                    'Nothing on this order can ship: no place marked available holds any of it.',
                })}
              </Alert>
            )}

            {from && (
              <Stack spacing={0.5}>
                <TextField
                  id="ship-from"
                  label={intl.formatMessage({
                    id: 'orders.ship.from',
                    defaultMessage: 'Ship from',
                  })}
                  select
                  required
                  fullWidth
                  // Where the dialog starts, once the places arrive, unless
                  // a list must be printed first (R14).
                  autoFocus={!printFirst}
                  value={fromLocationId}
                  onChange={(event) => chooseFrom(event.target.value)}
                  // The box shows the place; its figures are in the list.
                  slotProps={{
                    select: {
                      renderValue: (value) => {
                        const place = places.find(
                          (each) => each.locationId === value,
                        );
                        return place ? placeLabel(place) : '';
                      },
                    },
                  }}
                >
                  {places.map((place, index) => (
                    <MenuItem
                      key={place.locationId}
                      value={place.locationId}
                      // A long path wraps rather than being cut.
                      sx={{ whiteSpace: 'normal' }}
                    >
                      <ListItemText
                        primary={
                          index === 0 && places.length > 1
                            ? intl.formatMessage(
                                {
                                  id: 'orders.ship.shipsMost',
                                  defaultMessage: '{place} · ships the most',
                                },
                                { place: placeLabel(place) },
                              )
                            : placeLabel(place)
                        }
                        secondary={placeFigures(place)}
                      />
                    </MenuItem>
                  ))}
                </TextField>

                {unlisted > 0 && (
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary' }}
                  >
                    {intl.formatMessage(
                      {
                        id: 'orders.ship.unlisted',
                        defaultMessage:
                          '{count, plural, one {Only places that hold what this order still has to ship are listed. # other holds none.} other {Only places that hold what this order still has to ship are listed. # others hold none.}}',
                      },
                      { count: unlisted },
                    )}
                  </Typography>
                )}

                {/* One line saying what a change of place did. */}
                <Typography
                  variant="caption"
                  role="status"
                  sx={{ color: 'text.secondary' }}
                >
                  {changed &&
                    intl.formatMessage(
                      {
                        id: 'orders.ship.fromChanged',
                        defaultMessage:
                          'Read again for {place}: each quantity is now what can ship from there.',
                      },
                      { place: ownName(from) },
                    )}
                </Typography>

                {/* A list to carry to the shelf, from the place chosen
                    (R6); the lines then follow it. The way on, with the
                    focus, where Ship needs one not yet printed (R14). */}
                {printFirst && (
                  <Alert severity="info" role="note">
                    {intl.formatMessage(
                      {
                        id: 'orders.ship.printFirst',
                        defaultMessage:
                          'This organization ships from a printed pick list. Print one for {place} first.',
                      },
                      { place: ownName(from) },
                    )}
                  </Alert>
                )}
                <Box>
                  <Button
                    variant={printFirst ? 'contained' : 'outlined'}
                    size={printFirst ? 'medium' : 'small'}
                    autoFocus={printFirst}
                    disabled={pickList.printing || submitting}
                    onClick={() => void pickList.print(() => fromLocationId)}
                  >
                    {pickList.printing
                      ? intl.formatMessage({
                          id: 'orders.pickList.making',
                          defaultMessage: 'Making the list…',
                        })
                      : intl.formatMessage({
                          id: 'orders.pickList.printFromShip',
                          defaultMessage: 'Print pick list',
                        })}
                  </Button>
                </Box>
                {pickList.error && (
                  <Alert severity="error">{pickList.error}</Alert>
                )}
              </Stack>
            )}

            {/* The print Ship follows from here (R8). */}
            {following && (
              <Alert severity="info" role="note">
                {intl.formatMessage(
                  {
                    id: 'orders.ship.asPrinted',
                    defaultMessage:
                      'Lots as on Print {number}, {when}. Change a line only where another lot or quantity was taken.',
                  },
                  {
                    number: following.number,
                    when: formatWhen(following.printedAt),
                  },
                )}
              </Alert>
            )}

            {nothingHere && (
              <Alert severity="warning">
                {intl.formatMessage({
                  id: 'orders.ship.nothingFromHere',
                  defaultMessage: 'Nothing on this order can ship from here.',
                })}
              </Alert>
            )}

            {lotsError && (
              <Alert
                severity="error"
                action={
                  <Button
                    variant="text"
                    color="inherit"
                    onClick={() => setAttempt((count) => count + 1)}
                  >
                    {intl.formatMessage({
                      id: 'common.tryAgain',
                      defaultMessage: 'Try again',
                    })}
                  </Button>
                }
              >
                {lotsError}
              </Alert>
            )}

            {read.data !== null &&
              outstanding.map((line) => {
                const entry = planFor(line);
                const picking = pickingOf(line.id);
                const isChoosing = choosing?.lineId === line.id;
                const why = whyNot(line);
                const figures = figuresOf(line);
                // What the print lists, where Ship follows one that covers
                // the line and no lots chosen by hand settle it (S17a,
                // S20a): another quantity asks for its lots at the field,
                // and more that can ship now is said before Ship.
                const printed = !picks[line.id] ? figures?.printed : undefined;
                const otherQuantity = !!printed && entry?.asPrinted === false;
                const more =
                  printed && !otherQuantity
                    ? figures?.moreThanPrinted
                    : undefined;
                const otherQuantityId = `ship-${line.id}-other-quantity`;
                const refusedHere = lineRefused && refusedLineId === line.id;
                const refusedId = `ship-${line.id}-refused`;
                const describedBy = [
                  otherQuantity && otherQuantityId,
                  refusedHere && refusedId,
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <Stack key={line.id} spacing={1}>
                    {/* The field keeps its width and drops under the words,
                        at the right, when both no longer fit on a phone. */}
                    <Stack
                      direction="row"
                      spacing={2}
                      useFlexGap
                      sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                    >
                      <Stack
                        sx={{
                          flex: '1 1 0',
                          minWidth: `min(${rem(160)}, 100%)`,
                        }}
                      >
                        <Typography>{line.description}</Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: 'text.secondary' }}
                        >
                          {intl.formatMessage(
                            {
                              id: 'orders.ship.codeOutstanding',
                              defaultMessage: '{sku} — {quantity} outstanding',
                            },
                            {
                              sku: <Reference>{line.sku}</Reference>,
                              quantity: displayWithUnit(
                                line.quantityOutstanding,
                                line.unitOfMeasure,
                                intl,
                              ),
                            },
                          )}
                        </Typography>
                      </Stack>

                      <TextField
                        size="small"
                        label={intl.formatMessage({
                          id: 'orders.lines.ship',
                          defaultMessage: 'Ship',
                        })}
                        value={quantityOf(line)}
                        onChange={(event) =>
                          setQuantity(line.id, event.target.value)
                        }
                        inputRef={(input: HTMLInputElement | null) => {
                          // Refused for this line: focus is here.
                          if (input && focusLine.current === line.id) {
                            focusLine.current = null;
                            input.focus();
                          }
                        }}
                        slotProps={{
                          htmlInput: {
                            inputMode: 'decimal',
                            maxLength: 19,
                            'aria-label': intl.formatMessage(
                              {
                                id: 'orders.ship.lineLabel',
                                defaultMessage: 'Ship {sku}',
                              },
                              { sku: line.sku },
                            ),
                            // What the field needs, said under its line.
                            'aria-describedby': describedBy || undefined,
                          },
                        }}
                        sx={{ width: rem(140), ml: 'auto' }}
                      />
                    </Stack>

                    {refusedHere && (
                      <FormError id={refusedId} message={error!} />
                    )}

                    {why && <Alert severity="warning">{why}</Alert>}

                    {/* Not on the list Ship needs from here (R14): both
                        ways on, while it has a quantity. */}
                    {offList(line) && !isNothing(quantityOf(line)) && (
                      <Alert severity="warning">
                        {intl.formatMessage(
                          {
                            id: 'orders.ship.notOnList',
                            defaultMessage:
                              '{item} is not on Print {number}. Print the list again, or clear its quantity to ship the other lines now.',
                          },
                          {
                            item: line.description,
                            number: order.pickList?.number,
                          },
                        )}
                      </Alert>
                    )}

                    {/* Another quantity than the print's: at its field,
                        before Ship, which the server would refuse. */}
                    {printed && otherQuantity && (
                      <Alert id={otherQuantityId} severity="warning">
                        {intl.formatMessage(
                          {
                            id: 'orders.ship.otherThanPrinted',
                            defaultMessage:
                              'Print {number} lists {printed}. For another quantity, choose the lots it leaves from.',
                          },
                          {
                            number: order.pickList?.number,
                            printed: displayQuantity(printed),
                          },
                        )}
                      </Alert>
                    )}

                    {/* Received since the print: nobody has picked it, so
                        a new print comes first. Plain, as nothing is
                        wrong. */}
                    {printed && more && !isNothing(more) && (
                      <Typography
                        variant="body2"
                        sx={{ color: 'text.secondary' }}
                      >
                        {intl.formatMessage(
                          {
                            id: 'orders.ship.morePrinted',
                            defaultMessage:
                              'Print {number} lists {printed}. {more} more can ship now: print the list again to pick them, or choose lots.',
                          },
                          {
                            number: order.pickList?.number,
                            printed: displayQuantity(printed),
                            more: displayQuantity(more),
                          },
                        )}
                      </Typography>
                    )}

                    {entry?.exceedsOutstanding && (
                      <Alert severity="warning">
                        {intl.formatMessage(
                          {
                            id: 'orders.ship.tooMany',
                            defaultMessage:
                              'More than the {quantity} still outstanding. The server will refuse it.',
                          },
                          {
                            quantity: displayQuantity(line.quantityOutstanding),
                          },
                        )}
                      </Alert>
                    )}

                    {entry?.shortBy && (
                      <Alert severity="warning">
                        {intl.formatMessage(
                          {
                            id: 'orders.ship.short',
                            defaultMessage:
                              'This location is {quantity} short of {sku}.',
                          },
                          {
                            quantity: displayQuantity(entry.shortBy),
                            sku: <Reference>{line.sku}</Reference>,
                          },
                        )}
                      </Alert>
                    )}

                    {/* A printed lot no longer as printed: named with the
                        gap, before Ship (R8). */}
                    {followedOf(line.id).map((lot) =>
                      lot.expired ? (
                        <Alert key={pickKey(lot)} severity="warning">
                          {intl.formatMessage(
                            {
                              id: 'orders.ship.printedExpired',
                              defaultMessage:
                                '{code} has expired since the list was printed. Choose lots for {item}, or print the list again.',
                            },
                            {
                              code: <Reference>{lot.code}</Reference>,
                              item: line.description,
                            },
                          )}
                        </Alert>
                      ) : lot.shortBy ? (
                        <Alert key={pickKey(lot)} severity="warning">
                          {intl.formatMessage(
                            {
                              id: 'orders.ship.printedShort',
                              defaultMessage:
                                '{code} now has {onHand} on {shelf}, where the list says {quantity}: {shortBy} short. Choose lots for {item}, or print the list again.',
                            },
                            {
                              code: <Reference>{lot.code}</Reference>,
                              onHand: displayQuantity(lot.onHand),
                              shelf: nameAndCode(
                                lot.locationName ?? '',
                                lot.locationCode,
                              ),
                              quantity: displayQuantity(lot.quantity),
                              shortBy: displayQuantity(lot.shortBy),
                              item: line.description,
                            },
                          )}
                          {/* Who moved it, since the print, in a new tab
                              so what is typed here stays (R15). */}
                          {following && (
                            <Link
                              href={movementsPath({
                                lotId: lot.lotId,
                                locationId: lot.locationId,
                                from: organizationDayOf(following.printedAt),
                              })}
                              target="_blank"
                              rel="noopener"
                              underline="always"
                              // A space's width from the words before it.
                              sx={{ ml: 0.5 }}
                            >
                              {intl.formatMessage({
                                id: 'orders.ship.seeWhatMoved',
                                defaultMessage: 'See what moved',
                              })}
                            </Link>
                          )}
                        </Alert>
                      ) : null,
                    )}

                    {/* Shipped all the same: its slip reads the lot as it
                        is when printed (ADR-094, D2). */}
                    {expiryToAdd(entry, picking, followedOf(line.id)).map(
                      (lot) => (
                        <Alert key={pickKey(lot)} severity="warning">
                          {intl.formatMessage(
                            {
                              id: 'orders.ship.expiryToAdd',
                              defaultMessage:
                                'Lot {code}’s expiry has not been entered. The packing slip will show none until it is.',
                            },
                            { code: <Reference>{lot.code}</Reference> },
                          )}
                        </Alert>
                      ),
                    )}

                    {line.tracksLots &&
                      !isChoosing &&
                      !isNothing(quantityOf(line)) &&
                      (lotsPending ? (
                        <Skeleton variant="text" width="60%" />
                      ) : (
                        entry?.tracksLots && (
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                          >
                            <Typography
                              variant="body2"
                              sx={{ color: 'text.secondary', flexGrow: 1 }}
                            >
                              {lotsTaken(entry)}
                            </Typography>
                            <Button
                              variant="text"
                              size="small"
                              ref={(button) => {
                                // Back from its table, focus is here.
                                if (button && backTo.current === line.id) {
                                  backTo.current = null;
                                  button.focus();
                                }
                              }}
                              onClick={() => startChoosing(entry)}
                            >
                              {intl.formatMessage({
                                id: 'orders.ship.chooseLots',
                                defaultMessage: 'Choose lots',
                              })}
                            </Button>
                            {picks[line.id] && (
                              <Button
                                variant="text"
                                size="small"
                                onClick={() => dropPicks(line.id)}
                              >
                                {/* The way back: to the print where Ship
                                    follows one, else to the automatic
                                    pick. */}
                                {following && entry.printed.length > 0
                                  ? intl.formatMessage({
                                      id: 'orders.ship.asPrintedLots',
                                      defaultMessage: 'Use the lots as printed',
                                    })
                                  : intl.formatMessage({
                                      id: 'orders.ship.earliestExpiry',
                                      defaultMessage: 'Use earliest expiry',
                                    })}
                              </Button>
                            )}
                          </Stack>
                        )
                      ))}

                    {entry?.tracksLots && isChoosing && choosing && (
                      <>
                        <LotPickTable
                          lots={entry.lots}
                          keyOf={pickKey}
                          shelf={
                            from?.hasPlacesInside
                              ? (lot) => <PlacePath place={lot} />
                              : undefined
                          }
                          values={choosing.draft}
                          onChange={(key, value) =>
                            setChoosing({
                              ...choosing,
                              draft: { ...choosing.draft, [key]: value },
                            })
                          }
                          column={intl.formatMessage({
                            id: 'orders.lines.ship',
                            defaultMessage: 'Ship',
                          })}
                          // From a whole site, with its shelf: one lot on two
                          // shelves is two fields, each its own name.
                          fieldLabel={(lot) =>
                            from?.hasPlacesInside && lot.locationName
                              ? intl.formatMessage(
                                  {
                                    id: 'orders.ship.fromLotOnShelf',
                                    defaultMessage:
                                      'Ship from lot {code}, {shelf}',
                                  },
                                  {
                                    code: lot.code,
                                    shelf: nameAndCode(
                                      lot.locationName,
                                      lot.locationCode,
                                    ),
                                  },
                                )
                              : intl.formatMessage(
                                  {
                                    id: 'orders.ship.fromLot',
                                    defaultMessage: 'Ship from lot {code}',
                                  },
                                  { code: lot.code },
                                )
                          }
                          // Focus on its first quantity, as it opens.
                          focusFirst
                          minDaysLeft={minDaysLeft}
                        />

                        {minDaysLeft !== null &&
                          entry.lots.some((lot) => lot.shortDated) && (
                            <Typography variant="body2">
                              {intl.formatMessage(
                                {
                                  id: 'orders.ship.minDaysLeft',
                                  defaultMessage:
                                    'Customer needs {days, plural, one {# day} other {# days}} left: a lot with fewer is not taken unless you choose it.',
                                },
                                { days: minDaysLeft },
                              )}
                            </Typography>
                          )}

                        <Typography
                          variant="caption"
                          sx={{ color: 'text.secondary' }}
                        >
                          {intl.formatMessage(
                            {
                              id: 'orders.ship.mustAddUp',
                              defaultMessage: 'Must add up to {quantity}.',
                            },
                            {
                              quantity: displayQuantity(
                                toApiDecimal(quantityOf(line)) ??
                                  quantityOf(line),
                              ),
                            },
                          )}
                        </Typography>
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ justifyContent: 'flex-end' }}
                        >
                          <Button
                            variant="text"
                            size="small"
                            onClick={() => stopChoosing(false)}
                          >
                            {intl.formatMessage({
                              id: 'common.cancel',
                              defaultMessage: 'Cancel',
                            })}
                          </Button>
                          <Button
                            variant="outlined"
                            size="small"
                            onClick={() => stopChoosing(true)}
                          >
                            {intl.formatMessage({
                              id: 'orders.ship.useTheseLots',
                              defaultMessage: 'Use these lots',
                            })}
                          </Button>
                        </Stack>
                      </>
                    )}

                    {minDaysLeft !== null &&
                      entry &&
                      chosenShortDated(entry).map((lot) => (
                        <Alert key={lot.lotId} severity="warning">
                          {intl.formatMessage(
                            {
                              id: 'orders.ship.chosenShortDated',
                              defaultMessage:
                                '{code} has fewer than {days, plural, one {# day} other {# days}} left, which the customer needs. Ship it only if the customer agrees.',
                            },
                            {
                              code: <Reference>{lot.code}</Reference>,
                              days: minDaysLeft,
                            },
                          )}
                        </Alert>
                      ))}
                  </Stack>
                );
              })}

            {/* Asked only where it may differ from the list it follows,
                and kept only where the server finds it does (R15). */}
            {from && asksWhy && (
              <TextField
                id="ship-differs-reason"
                label={intl.formatMessage(
                  {
                    id: 'orders.ship.whyDiffers',
                    defaultMessage: 'Why it differs from Print {number}',
                  },
                  { number: order.pickList?.number },
                )}
                fullWidth
                multiline
                minRows={2}
                value={why}
                onChange={(event) => setWhy(event.target.value)}
                inputRef={(input: HTMLInputElement | null) => {
                  // After its refusal, focus is here.
                  if (input && focusWhy.current) {
                    focusWhy.current = false;
                    input.focus();
                  }
                }}
                error={whyRefused}
                helperText={
                  whyRefused
                    ? error
                    : needsList
                      ? intl.formatMessage({
                          id: 'orders.ship.whyDiffersNeeded',
                          defaultMessage:
                            'Needed where it differs: this organization ships from a printed list.',
                        })
                      : intl.formatMessage({
                          id: 'orders.ship.whyDiffersOptional',
                          defaultMessage:
                            'Optional. Kept on the shipment, beside what differs.',
                        })
                }
                slotProps={{ htmlInput: { maxLength: 500 } }}
              />
            )}

            {/* The names signed on the list it follows (R16). */}
            {from && followsList && (
              <SignedNamesFields
                idPrefix="ship"
                names={names}
                onChange={setNames}
                required={{
                  pickedBy: read.data?.pickedByRequired ?? false,
                  checkedBy: read.data?.checkedByRequired ?? false,
                }}
                refused={
                  nameRefused && error
                    ? { field: nameRefused, message: error }
                    : null
                }
                focus={focusName}
                ownName={session?.user.name ?? undefined}
              />
            )}

            {from && (
              <>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField
                    id="ship-carrier"
                    label={intl.formatMessage({
                      id: 'orders.ship.carrier',
                      defaultMessage: 'Carrier',
                    })}
                    fullWidth
                    value={carrier}
                    onChange={(event) => setCarrier(event.target.value)}
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                  />
                  <TextField
                    id="ship-tracking"
                    label={intl.formatMessage({
                      id: 'orders.ship.tracking',
                      defaultMessage: 'Tracking number',
                    })}
                    fullWidth
                    value={trackingNumber}
                    onChange={(event) => setTracking(event.target.value)}
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                  />
                </Stack>

                {/* Both stay optional: a number often comes once the goods
                    are packed, and Edit shipment details takes it on the
                    Shipments tab (ADR-097, S15a). */}
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {intl.formatMessage({
                    id: 'orders.ship.detailsLater',
                    defaultMessage:
                      'No carrier or tracking yet? You can add them after shipping.',
                  })}
                </Typography>

                <TextField
                  id="ship-note"
                  label={intl.formatMessage({
                    id: 'inventory.note',
                    defaultMessage: 'Note',
                  })}
                  fullWidth
                  multiline
                  minRows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  slotProps={{ htmlInput: { maxLength: 1000 } }}
                />

                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {intl.formatMessage({
                    id: 'orders.ship.together',
                    defaultMessage:
                      'Everything listed ships together, or nothing does. Set a line to 0 to leave it for a later shipment.',
                  })}
                </Typography>
              </>
            )}
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'orders.lines.ship',
            defaultMessage: 'Ship',
          })}
          pendingLabel={intl.formatMessage({
            id: 'orders.ship.pending',
            defaultMessage: 'Shipping…',
          })}
          disabled={
            !fromLocationId ||
            sending.length === 0 ||
            lotsPending ||
            printFirst ||
            sending.some(offList) ||
            // Nothing can ship from here, and no lot is chosen by hand,
            // as a short-dated one may be (A8): Ship would only refuse
            // (review 5).
            (nothingHere && !sending.some((line) => picks[line.id]))
          }
        />
      </form>
    </Dialog>
  );
}
