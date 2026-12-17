import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Link,
  ListItemText,
  MenuItem,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, Fragment, useMemo, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';

import type {
  HandOverPile,
  HandOverPlace,
  HandOverPlaces,
  HandOverPlanLine,
  LentRecordDetail,
  LentRecordEnvelope,
  LentRecordHandOverEnvelope,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DialogFooter } from '../components/dialog-footer';
import { ExpiryChip } from '../components/expiry-chip';
import { FormError } from '../components/form-error';
import { LotLink } from '../components/lot-link';
import { usePdfLinks } from '../components/pdf-links';
import { Reference } from '../components/reference';
import { listNameParts } from '../i18n/list-names';
import { LotPickTable } from '../inventory/lot-pick-table';
import { placeName, placePaths } from '../inventory/stock-places';
import { api, messageFor, withQuery } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import { isZero, sumDecimals, toScaled } from '../lib/decimal';
import { daysUntil } from '../lib/expiry';
import {
  displayQuantity,
  fieldQuantity,
  formatDay,
  NO_VALUE,
  SEPARATOR,
  toApiDecimal,
} from '../lib/format';
import { type Question, useDebouncedRead } from '../lib/use-debounced-read';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { placesAbove } from '../locations/places-shown';
import { leavesOf } from '../locations/tree';
import { rem } from '../theme/rem';
import { SelectHeading } from '../theme/select-heading';
import { ChosenCount } from './chosen-count';
import { lineRefused } from './line-refused';
import {
  byHandAt,
  canHandOverAt,
  placesListed,
  siteHoldingRest,
  startingPlace,
} from './take-from';
import { holderName, RECORD_WORDS } from './words';

const pileKey = (lineId: string, pile: HandOverPile) =>
  `${lineId} ${pile.lotId ?? ''} ${pile.locationId}`;

const lineHeadingId = (lineId: string) => `hand-over-line-${lineId}`;
const heldLineId = (lineId: string) => `hand-over-held-${lineId}`;
const chosenLineId = (lineId: string) => `hand-over-chosen-${lineId}`;
const BY_HAND_HEADING = 'hand-over-by-hand-only';

/**
 * A lent record not yet raised, as the Lend dialog holds it, for Raise and
 * hand over now (ADR-099, Q4b): the body Raise would send, and each line's
 * item named by its id.
 */
export interface HandOverDraft {
  body: {
    expectedBack: string;
    lines: { variantId: string; quantity: string; askedLotId?: string }[];
    /** The place asked for, where Lend… was opened from a row (S30a). */
    askedLocationId?: string;
  } & Record<string, unknown>;
  items: Record<string, string>;
}

/** The proposal for a draft asked again after a refusal, by its attempt. */
type DraftQuestion = Question & { attempt: number };

/**
 * Hand over's words that name the record or lending, each one whole
 * message chosen by the record's kind, so a consignment record's never
 * says 借出 in 中文 nor "lend" in English (the board's part ⑨, words ㊼ to
 * ㊿).
 */
const KIND_WORDS = {
  nothingAnywhere: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.nothingAnywhere',
      defaultMessage:
        'Nothing on this record can be handed over: no place holds any of it.',
    },
    consignment: {
      id: 'loans.handOver.nothingAnywhere.consignment',
      defaultMessage:
        'Nothing on this record can be handed over: no place holds any of it.',
    },
  }),
  editRecord: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.editRecord',
      defaultMessage: 'Edit the record',
    },
    consignment: {
      id: 'loans.handOver.editRecord.consignment',
      defaultMessage: 'Edit the record',
    },
  }),
  print: defineMessages<LentRecordKind>({
    loan: { id: 'loans.handOver.print', defaultMessage: 'Print the paper' },
    consignment: {
      id: 'loans.handOver.print.consignment',
      defaultMessage: 'Print the paper',
    },
  }),
  tooFewThere: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.tooFewThere',
      defaultMessage:
        '{now, select, yes {{sku} is {short} short here. Lend less, choose another place, or wait for stock.} other {{sku} is {short} short here. Edit the record first, choose another place, or wait for stock.}}',
    },
    consignment: {
      id: 'loans.handOver.tooFewThere.consignment',
      defaultMessage:
        '{now, select, yes {{sku} is {short} short here. Consign less, choose another place, or wait for stock.} other {{sku} is {short} short here. Edit the record first, choose another place, or wait for stock.}}',
    },
  }),
  held: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.held',
      defaultMessage:
        'Only {takeable} of {sku} can go: {held} {held, select, 1 {is} other {are}} held for {orders}. Ship {count, select, one {that order} other {those orders}} first, {now, select, yes {or lend what can go.} other {or edit the record to what can go.}}',
    },
    consignment: {
      id: 'loans.handOver.held.consignment',
      defaultMessage:
        'Only {takeable} of {sku} can go: {held} {held, select, 1 {is} other {are}} held for {orders}. Ship {count, select, one {that order} other {those orders}} first, {now, select, yes {or hand over what can go.} other {or edit the record to what can go.}}',
    },
  }),
  restAt: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.restAt',
      defaultMessage:
        'One hand-over takes from one site. {site} holds the rest: move it here first, or lend what is here and raise a second record.',
    },
    consignment: {
      id: 'loans.handOver.restAt.consignment',
      defaultMessage:
        'One hand-over takes from one site. {site} holds the rest: move it here first, or hand over what is here and raise a second record.',
    },
  }),
  expiredByHand: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.expiredByHand',
      defaultMessage:
        '{lot} has expired. Hand it over only if that is intended, such as for display.',
    },
    consignment: {
      id: 'loans.handOver.expiredByHand.consignment',
      defaultMessage:
        '{lot} has expired. Hand it over only if that is intended, such as for display.',
    },
  }),
};

/**
 * Hand over (ADR-099, R3; the v2 board's right): Take from, as Ship from
 * lists a sale's places (S27a; the v8 board): only the places of our own
 * that hold some of the record, each with what it hands over of each line,
 * nested places that hand over the same shown once (the read's listed), the
 * one that hands over the most first and chosen as it opens, a site as a
 * whole where two places inside it hold some (S32a); then, under By hand
 * only, the places that hold only what the proposal never takes or are
 * not available, never chosen by the dialog, Choose the lots by hand
 * opened at once when a person chooses one, and with those alone none
 * chosen and one grey line saying why. One grey line says first that
 * only places holding the goods are listed (S34a); with none holding any,
 * one alert, no list and Hand over off. The place asked for (S30a) is chosen where it hands over
 * every line in full, else one grey line says why another is. Each
 * line's lots and shelves as the server proposes them, earliest expiry
 * first, never an expired lot nor one that expires before the day
 * expected back, each left out named with why (S6a, S11a); a line the
 * lots that last cannot cover proposed short,
 * saying how many last (S8a), and refused until the rest is chosen by
 * hand. Choose the lots by hand draws Ship's lot table over every pile
 * there, an expired lot and one that expires before the day back among
 * them, the latter one amber line once chosen (E3). Received by, the name
 * signed on the paper (E4), and Print the paper.
 *
 * A line's lot asked for, from a lot's page (S18a), comes first, "asked
 * for" beside it, as a lot chosen by hand: one that expires before the day
 * back is one amber line, never left out; where it holds less than the
 * line, or nothing, at Take from, one grey line says so under the lots
 * proposed for the rest.
 *
 * Stock a confirmed sale holds (K31, S39a; the v10 board's part ②): the
 * proposal stops at what can go, and the server's sentence for it shows
 * under the line before the button, which stays off while it shows; the
 * orders named are links for a reader who may open orders, and Edit the
 * record stands beside Cancel. Raise and hand over now ends it "or lend
 * what can go", with no record to edit.
 *
 * Once and whole: a refusal, less on a shelf or stock held for a sale or
 * issued to a run, is said under the line it names, nothing moved, the
 * proposal read again and focus on that line. Focus on Take from as it
 * opens (the interaction table's sixth row), unless a person is already
 * in Received by while its places are read, whose name it would cut (#900).
 *
 * With `draft` in place of `record`, the Lend dialog's second step, Raise
 * and hand over now (Q4b): the proposal for the lines it holds, and one
 * save that raises the record and hands it over; no paper to print until
 * the record exists, and Cancel goes back to the Lend dialog's fields.
 */
export function HandOverDialog({
  record,
  draft,
  onClose,
  onHandedOver,
  onEdit,
}: {
  onClose: () => void;
  /** After the save; with `draft`, the record it raised and handed over. */
  onHandedOver: (raised: LentRecordDetail | null) => Promise<void>;
  /** Edit the record, for a reader who may, where the holds leave it short. */
  onEdit?: () => void;
} & (
  | { record: LentRecordDetail; draft?: undefined }
  | { record?: undefined; draft: HandOverDraft }
)) {
  const intl = useIntl();
  const can = useCan();
  const seesPlaces = can('locations.view');
  // A consignment record's lots are held to the store's minimum days
  // left, never its day (ADR-099, amended, R3; CS3a), in Ship's words.
  const minDays =
    record?.kind === 'consignment' ? { days: record.minDaysLeft } : null;
  // The record's kind, for its words (the board's part ⑨): a draft, Raise
  // and hand over now, is a loan's.
  const kind: LentRecordKind = record?.kind ?? 'loan';
  const pdf = usePdfLinks()(`/lent-records/${record?.id ?? ''}/pdf`);
  const { locations } = useLocations(seesPlaces);
  const ours = locations.filter((place) => place.isActive);
  const pathOf = placePaths(locations);
  const above = useMemo(() => placesAbove(locations), [locations]);
  // The place asked for (S30a), where Lend… was opened from a row.
  const askedId = record
    ? record.askedLocationId
    : (draft.body.askedLocationId ?? null);

  // Take from's places (S27a), read before anything is chosen, for a
  // reader who may see places: the record's, or a draft's lines by POST.
  const recordPlaces = useResource<HandOverPlaces>(
    record && seesPlaces ? `/lent-records/${record.id}/hand-over/places` : null,
  );
  const [placesAttempt, setPlacesAttempt] = useState(0);
  const placesQuestion: DraftQuestion | null =
    draft && seesPlaces
      ? {
          path: '/lent-records/hand-over-now/places',
          body: JSON.stringify({
            expectedBack: draft.body.expectedBack,
            lines: draft.body.lines,
          }),
          attempt: placesAttempt,
        }
      : null;
  const placesAnswer = useDebouncedRead<HandOverPlaces, DraftQuestion>(
    placesQuestion,
  );
  const draftPlaces =
    placesAnswer?.question.attempt === placesAttempt ? placesAnswer : null;
  const placesRead = record
    ? {
        data: recordPlaces.data,
        error: recordPlaces.error,
        retry: () => void recordPlaces.reload(),
      }
    : {
        data: draftPlaces?.value ?? null,
        error:
          draftPlaces && !draftPlaces.value
            ? messageFor(draftPlaces.failure)
            : null,
        retry: () => setPlacesAttempt((count) => count + 1),
      };
  const held = placesRead.data;
  const listed = useMemo(
    () => (held ? placesListed(held.places, askedId) : []),
    [held, askedId],
  );
  const start = held ? startingPlace(held, listed, askedId) : null;
  // The places the lots are proposed from, then those by hand only (S32a).
  const proposedFrom = listed.filter((place) => !place.byHandOnly);
  const byHandOnly = listed.filter((place) => place.byHandOnly);
  // A read asked and not yet answered: the only time grey bars show (K2).
  const readingPlaces = seesPlaces && !held && !placesRead.error;
  const nothingAnywhere = !!held && held.places.length === 0;
  // Places by hand alone: nothing is chosen, and one grey line says so.
  const nothingProposed =
    !!held && listed.length > 0 && proposedFrom.length === 0;
  // The exact places of our own with no row: they hold none of it (S34a).
  const unlisted = held
    ? leavesOf(locations).filter(
        (place) =>
          place.isActive &&
          !held.places.some((each) => each.locationId === place.id),
      ).length
    : 0;

  const [chosenFrom, setChosenFrom] = useState<string | null>(null);
  const fromLocationId = chosenFrom ?? start?.place?.locationId ?? '';
  const fromByHandOnly = !!listed.find(
    (place) => place.locationId === fromLocationId,
  )?.byHandOnly;
  const [receivedBy, setReceivedBy] = useState(record?.receivedBy ?? '');
  // Received by entered before Take from is drawn: Take from leaves the
  // focus there, so the rest of a name typed goes where it was typed.
  const [inReceivedBy, setInReceivedBy] = useState(false);
  /** What is typed for each pile, once Choose the lots by hand is pressed. */
  const [byHand, setByHand] = useState<Record<string, string> | null>(null);
  const [handErrors, setHandErrors] = useState<Record<string, string>>({});
  // A refusal, said under the line it names, else above the lines.
  const [lineRefusal, setLineRefusal] = useState<{
    lineId: string | null;
    message: string;
  } | null>(null);

  const recorded = useResource<LentRecordHandOverEnvelope>(
    record && fromLocationId
      ? withQuery(`/lent-records/${record.id}/hand-over`, { fromLocationId })
      : null,
  );
  // A draft's proposal by POST, for its lines; asked again after a refusal.
  const [attempt, setAttempt] = useState(0);
  const question: DraftQuestion | null =
    draft && fromLocationId
      ? {
          path: '/lent-records/hand-over-now/preview',
          body: JSON.stringify({
            fromLocationId,
            expectedBack: draft.body.expectedBack,
            lines: draft.body.lines,
          }),
          attempt,
        }
      : null;
  const answer = useDebouncedRead<LentRecordHandOverEnvelope, DraftQuestion>(
    question,
  );
  // Its lines kept while they are asked again after a refusal, as a
  // record's are, so the refusal stays under its line with focus on it.
  const current =
    question && answer?.question.body === question.body ? answer : null;
  const { data, error, reload } = record
    ? recorded
    : {
        data: current?.value ?? null,
        error: current && !current.value ? messageFor(current.failure) : null,
        reload: async () => setAttempt((count) => count + 1),
      };
  const plan =
    data?.handOver.fromLocationId === fromLocationId ? data.handOver : null;
  // A place by hand only opens Choose the lots by hand at once (S32a),
  // every field empty: the dialog never chooses there (K27).
  const picking =
    byHand ?? (fromByHandOnly && plan ? typedFrom(plan.lines, false) : null);
  // Lines confirmed sales leave short, proposed: Hand over stays off (K31).
  const heldLines = picking
    ? []
    : (plan?.lines ?? []).filter(
        (line) => line.heldForSales && line.shortBy !== null,
      );
  // Lines chosen by hand that do not add up: Hand over stays off (2nd 4),
  // so a refusal that they do not is rarely met. A figure that is not one
  // leaves its line out, for its field to say so on Hand over.
  const unbalanced = picking
    ? (plan?.lines ?? []).filter((line) => {
        const sum = chosenOf(line, picking);
        return sum !== null && sum !== toScaled(line.quantity);
      })
    : [];
  // The proposal asked for the place chosen, and not yet answered.
  const readingPlan =
    !!fromLocationId &&
    !error &&
    (record ? !plan : !current || current.question.attempt !== attempt);

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit<LentRecordDetail | null>(onHandedOver, {
    success: (raised) => {
      const done = raised ?? record!;
      return intl.formatMessage(
        {
          id: 'loans.handOver.done',
          defaultMessage:
            'Handed over {number}. The goods are now with {holder}.',
        },
        { number: done.number, holder: holderName(done, intl) },
      );
    },
  });

  function close() {
    if (submitting) return;
    reset();
    onClose();
  }

  function chooseByHand() {
    if (!plan) return;
    setByHand(typedFrom(plan.lines));
  }

  function focusLine(lineId: string | null) {
    // After the line's words are drawn.
    setTimeout(() => {
      document
        .getElementById(lineId ? lineHeadingId(lineId) : 'hand-over-lines')
        ?.focus();
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!plan) return;
    setLineRefusal(null);

    // Each typed quantity read as the API takes it (ADR-025, ADR-054).
    const picks: {
      lineId: string;
      lotId?: string;
      locationId: string;
      quantity: string;
    }[] = [];
    const typed: Record<string, string> = {};
    if (picking) {
      for (const line of plan.lines) {
        for (const pile of line.piles) {
          const key = pileKey(line.lineId, pile);
          const text = picking[key]?.trim() ?? '';
          if (!text) continue;
          const value = toApiDecimal(text);
          if (value === null) {
            typed[key] = intl.formatMessage({
              id: 'supplierReturns.raise.quantityInvalid',
              defaultMessage: 'Type a quantity, such as 12.',
            });
            continue;
          }
          if (isZero(value)) continue;
          picks.push({
            lineId: line.lineId,
            ...(pile.lotId && { lotId: pile.lotId }),
            locationId: pile.locationId,
            quantity: value,
          });
        }
      }
    }
    setHandErrors(typed);
    const firstTyped = Object.keys(typed)[0];
    if (firstTyped) {
      document.getElementById(pileFieldId(firstTyped))?.focus();
      return;
    }

    // A line the proposal leaves short, not chosen by hand: refused here,
    // nothing sent (S8a), at that line.
    const short = plan.lines.find(
      (line) =>
        line.shortBy !== null &&
        !picks.some((pick) => pick.lineId === line.lineId),
    );
    if (short) {
      setLineRefusal({
        lineId: short.lineId,
        message: shortWords(short, plan.expectedBack, !record, intl, minDays),
      });
      focusLine(short.lineId);
      return;
    }

    const handOver = {
      fromLocationId,
      ...(receivedBy.trim() && { receivedBy: receivedBy.trim() }),
      ...(picks.length && { byHand: picks }),
    };
    void submit(async () => {
      try {
        if (draft) {
          // Raised and handed over in one save (Q4b), each line chosen by
          // hand named by its item, as the proposal names it.
          const { lentRecord } = await api<LentRecordEnvelope>(
            '/lent-records/hand-over-now',
            {
              method: 'POST',
              body: JSON.stringify({ ...draft.body, ...handOver }),
            },
          );
          return lentRecord;
        }
        await api(`/lent-records/${record.id}/hand-over`, {
          method: 'POST',
          body: JSON.stringify(handOver),
        });
        return null;
      } catch (caught) {
        // Nothing moved: the shelves read again, the refusal at its line
        // where that line is shown, else at the dialog's top (2nd 20).
        const lineId = lineRefused(caught)?.lineId;
        if (lineId && plan.lines.some((line) => line.lineId === lineId)) {
          setLineRefusal({ lineId, message: messageFor(caught) });
          focusLine(lineId);
        }
        void reload();
        throw caught;
      }
    });
  }

  /**
   * A place as Take from writes it: its path, a whole site's kind, and
   * "(not available)" for one marked so (S27a).
   */
  function placeLabel(place: HandOverPlace): string {
    const path = placeName(place);
    const label = place.hasPlacesInside
      ? intl.formatMessage(
          {
            id: 'orders.ship.wholePlace',
            defaultMessage:
              '{place} · {type, select, site {whole site} zone {whole zone} aisle {whole aisle} other {every place inside}}',
          },
          { place: path, type: place.type },
        )
      : path;
    return place.isAvailable
      ? label
      : intl.formatMessage(
          {
            id: 'orders.return.notAvailable',
            defaultMessage: '{name} (not available)',
          },
          { name: label },
        );
  }

  /**
   * A place in Take from's list: the place asked for marked so (S30a);
   * else the first, where there is more than one, as the one that hands
   * over the most.
   */
  function placeChoice(place: HandOverPlace, index: number): string {
    if (place.locationId === askedId) {
      return intl.formatMessage(
        {
          id: 'loans.handOver.askedPlace',
          defaultMessage: '{place} · asked for',
        },
        { place: placeLabel(place) },
      );
    }
    return index === 0 &&
      proposedFrom.length > 1 &&
      !place.byHandOnly &&
      !handsOverNone(place)
      ? intl.formatMessage(
          {
            id: 'loans.handOver.handsOverMost',
            defaultMessage: '{place} · hands over the most',
          },
          { place: placeLabel(place) },
        )
      : placeLabel(place);
  }

  /**
   * What a place hands over of each line, the read's figures, for the
   * lines it holds some of: of each line's quantity where the lots are
   * proposed from it, "0 of" each it holds where confirmed sales hold all
   * it could give (2nd 1); by hand only, what Choose the lots by hand
   * lists there (S32a).
   */
  function placeFigures(place: HandOverPlace): string {
    const lines = held?.lines ?? [];
    const none = handsOverNone(place);
    if (place.byHandOnly) {
      return lines
        .filter((line) => !isZero(byHandAt(place, line.lineId) || '0'))
        .map((line) =>
          intl.formatMessage(
            {
              id: 'loans.handOver.placeByHand',
              defaultMessage: '{item} {count}, by hand only',
            },
            {
              item: line.sku,
              count: displayQuantity(byHandAt(place, line.lineId)),
            },
          ),
        )
        .join(SEPARATOR);
    }
    return lines
      .filter(
        (line) =>
          !isZero((none ? byHandAt : canHandOverAt)(place, line.lineId) || '0'),
      )
      .map((line) =>
        intl.formatMessage(
          {
            id: 'loans.handOver.placeLine',
            defaultMessage: '{item} {count} of {quantity}',
          },
          {
            item: line.sku,
            count: displayQuantity(canHandOverAt(place, line.lineId)),
            quantity: displayQuantity(line.quantity),
          },
        ),
      )
      .join(SEPARATOR);
  }

  /** A row of Take from's list: the place, and its figures under it. */
  function placeItem(place: HandOverPlace, index: number) {
    return (
      <MenuItem
        key={place.locationId}
        value={place.locationId}
        // Read with By hand only, its heading (2nd 9).
        aria-describedby={place.byHandOnly ? BY_HAND_HEADING : undefined}
        // A long path wraps rather than being cut.
        sx={{ whiteSpace: 'normal' }}
      >
        <ListItemText
          primary={<span translate="no">{placeChoice(place, index)}</span>}
          secondary={placeFigures(place)}
        />
      </MenuItem>
    );
  }

  /** The place asked for and the one chosen instead, for its grey line. */
  function askedWords(chosen: HandOverPlace) {
    return {
      place: (
        <span translate="no">{(askedId && pathOf(askedId)) ?? NO_VALUE}</span>
      ),
      chosen: <span translate="no">{placeLabel(chosen)}</span>,
    };
  }

  // Another site holding what a line lacks here, by its name (K30).
  const restSite = (lineId: string) => {
    const site =
      held && siteHoldingRest(held.places, lineId, fromLocationId, above);
    return site ? (pathOf(site) ?? null) : null;
  };

  // Each line's item, by the record's line, or a draft's by its item.
  const itemOf = (lineId: string) =>
    record
      ? record.lines.find((line) => line.id === lineId)?.description
      : draft.items[lineId];

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {record
            ? intl.formatMessage(
                {
                  id: 'loans.handOver.title',
                  defaultMessage: 'Hand over · {number}',
                },
                { number: record.number },
              )
            : intl.formatMessage({
                id: 'loans.lend.handOverNow',
                defaultMessage: 'Raise and hand over now',
              })}
        </DialogTitle>
        <DialogContent>
          {/* Room above the first field, so Take from's label shows whole
              (K1), as Add line's dialog has. */}
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            {refusal && !lineRefusal?.lineId && <FormError message={refusal} />}
            {lineRefusal && !lineRefusal.lineId && (
              <FormError message={lineRefusal.message} />
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {!seesPlaces ? (
                <Alert severity="info" sx={{ flex: 1 }}>
                  {intl.formatMessage({
                    id: 'locations.site.unreadable',
                    defaultMessage:
                      'You can’t see the organization’s locations, so you can’t choose one here.',
                  })}
                </Alert>
              ) : listed.length > 0 ? (
                // As wide as Received by beside it, as a full-width field.
                <Stack spacing={0.5} sx={{ width: '100%', minWidth: 0 }}>
                  <TextField
                    id="hand-over-from"
                    select
                    fullWidth
                    required
                    autoFocus={!inReceivedBy}
                    label={intl.formatMessage({
                      id: 'loans.handOver.from',
                      defaultMessage: 'Take from',
                    })}
                    value={fromLocationId}
                    onChange={(event) => {
                      setChosenFrom(event.target.value);
                      setByHand(null);
                      setHandErrors({});
                      setLineRefusal(null);
                    }}
                    slotProps={{
                      select: {
                        displayEmpty: true,
                        // The box shows the place; its figures are in the list.
                        renderValue: (value) => {
                          const place = listed.find(
                            (each) => each.locationId === value,
                          );
                          return place ? (
                            <span translate="no">{placeLabel(place)}</span>
                          ) : (
                            intl.formatMessage({
                              id: 'loans.handOver.chooseFrom',
                              defaultMessage:
                                'Choose where the goods leave from',
                            })
                          );
                        },
                      },
                      inputLabel: { shrink: true },
                    }}
                  >
                    {proposedFrom.map(placeItem)}
                    {byHandOnly.length > 0 && (
                      <SelectHeading id={BY_HAND_HEADING}>
                        {intl.formatMessage({
                          id: 'loans.handOver.byHandOnly',
                          defaultMessage: 'By hand only',
                        })}
                      </SelectHeading>
                    )}
                    {byHandOnly.map((place) =>
                      placeItem(place, proposedFrom.length),
                    )}
                  </TextField>
                  {nothingProposed && chosenFrom === null && (
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary' }}
                    >
                      {intl.formatMessage({
                        id: 'loans.handOver.nothingProposed',
                        defaultMessage:
                          'No lot can be proposed for this record. Choose a place and pick the lots by hand.',
                      })}
                    </Typography>
                  )}
                  {/* Under Take from, the store's minimum (words.md's ⑤). */}
                  {minDays?.days != null && (
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary' }}
                    >
                      {intl.formatMessage(
                        {
                          id: 'loans.handOver.storeMinDays',
                          defaultMessage:
                            'The store needs {days, plural, one {# day} other {# days}} left: a lot with fewer is not taken unless you choose it.',
                        },
                        { days: minDays.days },
                      )}
                    </Typography>
                  )}
                  {unlisted > 0 && (
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary' }}
                    >
                      {intl.formatMessage(
                        {
                          id: 'loans.handOver.unlisted',
                          defaultMessage:
                            '{count, plural, one {Only places that hold these goods are listed. # other holds none.} other {Only places that hold these goods are listed. # others hold none.}}',
                        },
                        { count: unlisted },
                      )}
                    </Typography>
                  )}
                  {chosenFrom === null && start?.asked && start.place && (
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary' }}
                    >
                      {start.asked === 'part'
                        ? intl.formatMessage(
                            {
                              id: 'loans.handOver.askedPlacePart',
                              defaultMessage:
                                '{place}, asked for, can hand over only part of this record. {chosen} is chosen instead.',
                            },
                            askedWords(start.place),
                          )
                        : start.asked === 'byHand'
                          ? intl.formatMessage(
                              {
                                id: 'loans.handOver.askedPlaceByHand',
                                defaultMessage:
                                  '{place}, asked for, can be taken from by hand only. {chosen} is chosen instead; choose {place} in the list to pick its lots yourself.',
                              },
                              askedWords(start.place),
                            )
                          : intl.formatMessage(
                              {
                                id: 'loans.handOver.askedPlaceNothing',
                                defaultMessage:
                                  '{place}, asked for, holds nothing on this record now. {chosen} is chosen instead.',
                              },
                              askedWords(start.place),
                            )}
                    </Typography>
                  )}
                </Stack>
              ) : (
                // Room beside Received by while the places are read.
                <Stack sx={{ width: '100%' }} />
              )}
              <TextField
                id="hand-over-received-by"
                fullWidth
                label={intl.formatMessage({
                  id: 'loans.receivedBy',
                  defaultMessage: 'Received by',
                })}
                value={receivedBy}
                onChange={(event) => setReceivedBy(event.target.value)}
                onFocus={() => setInReceivedBy(true)}
                helperText={intl.formatMessage(
                  RECORD_WORDS.receivedByHelp[kind],
                )}
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
            </Stack>

            {placesRead.error && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" onClick={placesRead.retry}>
                    {intl.formatMessage({
                      id: 'common.tryAgain',
                      defaultMessage: 'Try again',
                    })}
                  </Button>
                }
              >
                {placesRead.error}
              </Alert>
            )}

            {nothingAnywhere && (
              <Alert severity="warning">
                {intl.formatMessage(KIND_WORDS.nothingAnywhere[kind])}
              </Alert>
            )}

            {error && fromLocationId && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" onClick={() => void reload()}>
                    {intl.formatMessage({
                      id: 'common.tryAgain',
                      defaultMessage: 'Try again',
                    })}
                  </Button>
                }
              >
                {error}
              </Alert>
            )}

            {/* Grey only while a read was asked and has not answered (K2). */}
            {(readingPlaces || readingPlan) && (
              <Skeleton variant="rounded" height={rem(160)} />
            )}

            {plan && (
              <Stack spacing={3} id="hand-over-lines" tabIndex={-1}>
                {plan.lines.map((line) => {
                  return (
                    <Stack key={line.lineId} spacing={1}>
                      <Typography
                        id={lineHeadingId(line.lineId)}
                        tabIndex={-1}
                        variant="h6"
                        component="h3"
                      >
                        {intl.formatMessage(
                          {
                            id: 'loans.handOver.line',
                            defaultMessage:
                              '{item} {sku} · {quantity} to hand over',
                          },
                          {
                            item: itemOf(line.lineId) ?? '',
                            sku: <Reference>{line.sku}</Reference>,
                            quantity: displayQuantity(line.quantity),
                          },
                        )}
                      </Typography>
                      {lineRefusal?.lineId === line.lineId && (
                        <FormError message={lineRefusal.message} />
                      )}
                      {line.piles.length === 0 ? (
                        // Nothing of it here: said, not an empty table.
                        <Typography>
                          {intl.formatMessage(
                            {
                              id: 'loans.handOver.noneHere',
                              defaultMessage: 'None of {sku} is at {place}.',
                            },
                            {
                              sku: <Reference>{line.sku}</Reference>,
                              place: (
                                <span translate="no">
                                  {pathOf(fromLocationId) ?? NO_VALUE}
                                </span>
                              ),
                            },
                          )}
                        </Typography>
                      ) : picking ? (
                        <LotPickTable
                          lots={line.piles.map((pile) => ({
                            ...pile,
                            code: pile.lotCode,
                            // Short of the store's minimum, said as soon
                            // as listed, in Ship's words (review 48).
                            shortDated: !!minDays && pile.expiresBeforeDue,
                          }))}
                          minDaysLeft={minDays?.days ?? null}
                          keyOf={(pile) => pileKey(line.lineId, pile)}
                          idOf={(pile) =>
                            pileFieldId(pileKey(line.lineId, pile))
                          }
                          shelf={(pile) => (
                            <span translate="no">{shelfName(pile)}</span>
                          )}
                          values={picking}
                          onChange={(key, value) => {
                            setByHand((current) => ({
                              ...(current ?? picking),
                              [key]: value,
                            }));
                            setHandErrors((current) => ({
                              ...current,
                              [key]: '',
                            }));
                          }}
                          column={intl.formatMessage({
                            id: 'loans.handOver.take',
                            defaultMessage: 'Take',
                          })}
                          fieldLabel={(pile) =>
                            intl.formatMessage(
                              {
                                id: 'loans.handOver.takeFrom',
                                defaultMessage: 'Take {what} from {shelf}',
                              },
                              {
                                what: pile.lotCode ?? line.sku,
                                shelf: shelfName(pile),
                              },
                            )
                          }
                          takesExpired
                          errors={Object.fromEntries(
                            Object.entries(handErrors).filter(
                              ([, each]) => each,
                            ),
                          )}
                        />
                      ) : (
                        <>
                          {minDays?.days != null && (
                            <LeftForStore line={line} days={minDays.days} />
                          )}
                          <Proposed line={line} />
                        </>
                      )}
                      {picking && line.piles.length > 0 && (
                        <ChosenOfLine line={line} picking={picking} />
                      )}
                      <LineNotes
                        line={line}
                        due={plan.expectedBack}
                        chosen={picking}
                        minDays={minDays}
                      />
                      {!picking && line.askedLot && (
                        <AskedLotNote
                          line={line}
                          site={
                            ours.find((place) => place.id === fromLocationId)
                              ?.name ?? NO_VALUE
                          }
                        />
                      )}
                      {!picking &&
                        line.shortBy !== null &&
                        (line.heldForSales ? (
                          <HeldLine line={line} now={!record} kind={kind} />
                        ) : (
                          <Alert severity="warning">
                            {shortWords(
                              line,
                              plan.expectedBack,
                              !record,
                              intl,
                              minDays,
                            )}
                          </Alert>
                        ))}
                      {!picking &&
                        line.shortBy !== null &&
                        !line.heldForSales && (
                          <RestAt site={restSite(line.lineId)} kind={kind} />
                        )}
                    </Stack>
                  );
                })}

                {!picking && (
                  <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <Typography
                      variant="body2"
                      sx={{ color: 'text.secondary' }}
                    >
                      {minDays
                        ? intl.formatMessage({
                            id: 'loans.handOver.proposedConsignment',
                            defaultMessage:
                              'Earliest expiry first. An expired lot is never proposed.',
                          })
                        : intl.formatMessage({
                            id: 'loans.handOver.proposed',
                            defaultMessage:
                              'Earliest expiry first. An expired lot, or one that expires before it is due back, is never proposed.',
                          })}
                    </Typography>
                    <Button variant="outlined" onClick={chooseByHand}>
                      {intl.formatMessage({
                        id: 'loans.handOver.byHand',
                        defaultMessage: 'Choose the lots by hand',
                      })}
                    </Button>
                  </Stack>
                )}
              </Stack>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          disabled={!plan || heldLines.length > 0 || unbalanced.length > 0}
          describedBy={
            heldLines.length
              ? heldLines.map((line) => heldLineId(line.lineId)).join(' ')
              : unbalanced.length
                ? unbalanced.map((line) => chosenLineId(line.lineId)).join(' ')
                : undefined
          }
          beforeCancel={
            record &&
            onEdit &&
            heldLines.length > 0 && (
              <Button variant="text" onClick={onEdit} disabled={submitting}>
                {intl.formatMessage(KIND_WORDS.editRecord[kind])}
              </Button>
            )
          }
          start={
            // The paper is the record's, so there is none before it exists.
            record && (
              <Button
                variant="text"
                href={pdf.print}
                target="_blank"
                rel="noopener"
              >
                {intl.formatMessage(KIND_WORDS.print[kind])}
              </Button>
            )
          }
          label={intl.formatMessage({
            id: 'loans.handOver.action',
            defaultMessage: 'Hand over',
          })}
          pendingLabel={intl.formatMessage({
            id: 'loans.handOver.pending',
            defaultMessage: 'Handing over…',
          })}
        />
      </form>
    </Dialog>
  );
}

const pileFieldId = (key: string) => `hand-over-${key.replace(/\s+/g, '-')}`;

/**
 * A place the lots are proposed from that hands over none of any line:
 * one whose goods confirmed sales hold in full (2nd 1).
 */
function handsOverNone(place: HandOverPlace): boolean {
  return place.lines.every((line) => isZero(line.canHandOver));
}

/**
 * What Choose the lots by hand starts with: each pile's take as the
 * proposal gives it, as typed, an empty field where it takes none; at a
 * place by hand only, `proposed` false, every field empty (K27).
 */
function typedFrom(
  lines: HandOverPlanLine[],
  proposed = true,
): Record<string, string> {
  return Object.fromEntries(
    lines.flatMap((line) =>
      line.piles.map((pile) => [
        pileKey(line.lineId, pile),
        !proposed || isZero(pile.take) ? '' : fieldQuantity(pile.take),
      ]),
    ),
  );
}

/**
 * What is typed for a line in Choose the lots by hand, summed exactly
 * (ADR-025's scaled sum), each figure as the API reads it; null where one
 * is not a figure.
 */
function chosenOf(
  line: HandOverPlanLine,
  picking: Record<string, string>,
): bigint | null {
  return sumDecimals(
    line.piles.map((pile) => {
      const text = picking[pileKey(line.lineId, pile)]?.trim() ?? '';
      return text ? (toApiDecimal(text) ?? '-') : '0';
    }),
  );
}

/** A line's count under its piles chosen by hand (review 29). */
function ChosenOfLine({
  line,
  picking,
}: {
  line: HandOverPlanLine;
  picking: Record<string, string>;
}) {
  const sum = chosenOf(line, picking);
  if (sum === null) return null;
  return (
    <ChosenCount
      id={chosenLineId(line.lineId)}
      sum={sum}
      quantity={line.quantity}
    />
  );
}

/** A pile's shelf, or nothing for a reader who does not see places. */
function shelfName(pile: HandOverPile): string {
  return pile.locationName === null ? NO_VALUE : placeName(pile);
}

/**
 * A line the proposal leaves short (S8a): where lots that expire before
 * the day back are what it lacks, how many last; otherwise by how much it
 * is short there. The server's figures, never the browser's sums.
 */
function shortWords(
  line: HandOverPlanLine,
  due: string,
  /** Raise and hand over now, which has no record to edit yet (K7). */
  now: boolean,
  intl: ReturnType<typeof useIntl>,
  /** A consignment record's, the store's minimum days left (CS3a). */
  minDays: { days: number | null } | null = null,
): string {
  if (minDays && line.expiresBeforeDue !== null && line.lasting !== null) {
    return intl.formatMessage(
      {
        id: 'loans.handOver.tooFewDaysLeft',
        defaultMessage:
          'Only {count} of {quantity} have the {days, plural, one {# day} other {# days}} left the store needs. Choose the other {rest} by hand.',
      },
      {
        count: displayQuantity(line.lasting),
        quantity: displayQuantity(line.quantity),
        days: minDays.days ?? 0,
        rest: displayQuantity(line.shortBy ?? '0'),
      },
    );
  }
  if (line.expiresBeforeDue !== null && line.lasting !== null) {
    return intl.formatMessage(
      {
        id: 'loans.handOver.tooFewLast',
        defaultMessage:
          'Only {count} of {quantity} last until {due}. Choose the other {rest} by hand.',
      },
      {
        count: displayQuantity(line.lasting),
        quantity: displayQuantity(line.quantity),
        due: formatDay(due),
        rest: displayQuantity(line.shortBy ?? '0'),
      },
    );
  }
  return intl.formatMessage(
    KIND_WORDS.tooFewThere[minDays ? 'consignment' : 'loan'],
    {
      sku: line.sku,
      short: displayQuantity(line.shortBy ?? '0'),
      now: now ? 'yes' : 'no',
    },
  );
}

/**
 * A line confirmed sales leave short (K31, S39a): the server's sentence,
 * one amber line before the button, each order a link for a reader who
 * may open orders; to others the server names none, and the line says
 * confirmed orders (2nd 19, S55a).
 */
function HeldLine({
  line,
  now,
  kind,
}: {
  line: HandOverPlanLine;
  now: boolean;
  kind: LentRecordKind;
}) {
  const intl = useIntl();
  const can = useCan();
  const held = line.heldForSales!;
  const opensOrders = can('orders.view');
  return (
    <Alert severity="warning">
      <span id={heldLineId(line.lineId)}>
        {intl.formatMessage(KIND_WORDS.held[kind], {
          sku: line.sku,
          takeable: displayQuantity(held.takeable),
          held: displayQuantity(held.held),
          // None for a reader who may not open orders (2nd 19, S55a).
          orders: !held.orders.length
            ? intl.formatMessage({
                id: 'stock.heldForConfirmedOrders',
                defaultMessage: 'confirmed orders',
              })
            : listNameParts(
                intl,
                held.orders.map((order) => order.number),
                { type: 'conjunction' },
                (number, index) => (
                  <Fragment key={held.orders[index]!.id}>
                    {opensOrders ? (
                      // In a new tab, as Ship's, so a Raise and hand
                      // over now typed here stays (2nd 7).
                      <Link
                        href={`/orders/${held.orders[index]!.id}`}
                        target="_blank"
                        rel="noopener"
                        underline="always"
                      >
                        <Reference>{number}</Reference>
                      </Link>
                    ) : (
                      <Reference>{number}</Reference>
                    )}
                  </Fragment>
                ),
              ),
          count: held.orders.length === 1 ? 'one' : 'other',
          now: now ? 'yes' : 'no',
        })}
      </span>
    </Alert>
  );
}

/**
 * Where another site holds what a line lacks at the place chosen (K30,
 * review 38): one grey line, since one hand-over takes from one site.
 */
function RestAt({ site, kind }: { site: string | null; kind: LentRecordKind }) {
  const intl = useIntl();
  if (!site) return null;
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {intl.formatMessage(KIND_WORDS.restAt[kind], {
        site: <span translate="no">{site}</span>,
      })}
    </Typography>
  );
}

/** The proposal for a line: the piles it takes from, and how many. */
function Proposed({ line }: { line: HandOverPlanLine }) {
  const intl = useIntl();
  const taken = line.piles.filter((pile) => !isZero(pile.take));
  if (!taken.length) return null;
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            {line.tracksLots && (
              <TableCell>
                {intl.formatMessage({
                  id: 'inventory.lot',
                  defaultMessage: 'Lot',
                })}
              </TableCell>
            )}
            <TableCell>
              {intl.formatMessage({
                id: 'orders.ship.shelf',
                defaultMessage: 'Shelf',
              })}
            </TableCell>
            <TableCell align="right">
              {intl.formatMessage({
                id: 'loans.handOver.onShelf',
                defaultMessage: 'On the shelf',
              })}
            </TableCell>
            <TableCell align="right">
              {intl.formatMessage({
                id: 'loans.handOver.take',
                defaultMessage: 'Take',
              })}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {taken.map((pile) => (
            <TableRow key={pileKey(line.lineId, pile)}>
              {line.tracksLots && (
                <TableCell>
                  <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                    {pile.lotId && pile.lotCode ? (
                      <span>
                        <LotLink id={pile.lotId} code={pile.lotCode} />
                        {pile.asked && (
                          <>
                            {' '}
                            <Typography
                              component="span"
                              variant="body2"
                              sx={{ color: 'text.secondary' }}
                            >
                              {intl.formatMessage({
                                id: 'loans.handOver.asked',
                                defaultMessage: '· asked for',
                              })}
                            </Typography>
                          </>
                        )}
                      </span>
                    ) : (
                      NO_VALUE
                    )}
                    <ExpiryChip
                      expiresAt={pile.expiresAt}
                      expiry={pile.expiry}
                    />
                  </Stack>
                </TableCell>
              )}
              <TableCell>
                <span translate="no">{shelfName(pile)}</span>
              </TableCell>
              <TableCell align="right">
                {displayQuantity(pile.onHand)}
              </TableCell>
              <TableCell align="right">{displayQuantity(pile.take)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/**
 * Each lot left out and why (S6a, S11a), once each, while proposed; once
 * chosen by hand, one amber line for each lot chosen that expires before
 * the day back (E3), or that has expired (K25), which can still go. The lot asked for is proposed as
 * one chosen by hand (S18a), so it has that amber line, never "Not
 * proposed".
 */
function LineNotes({
  line,
  due,
  chosen,
  minDays,
}: {
  line: HandOverPlanLine;
  due: string;
  chosen: Record<string, string> | null;
  /**
   * A consignment record's, the store's minimum days left: a lot chosen
   * with fewer says so (words ㉟), and one left out for it is said under
   * Take from (⑤) and above the proposal, lot by lot (㉞).
   */
  minDays: { days: number | null } | null;
}) {
  const intl = useIntl();
  const seen = new Set<string>();
  // Whether a pile's lot goes as chosen by hand: typed, or asked for.
  const byHand = (pile: HandOverPlanLine['piles'][number]) =>
    !!chosen || (pile.asked && !isZero(pile.take));
  const lots = line.piles.filter((pile) => {
    if (!pile.lotId || seen.has(pile.lotId)) return false;
    if (!chosen && pile.asked) {
      if (!byHand(pile) || !pile.expiresBeforeDue) return false;
    } else if (chosen) {
      const typed = chosen[pileKey(line.lineId, pile)]?.trim();
      if (!typed || !(pile.expiresBeforeDue || pile.expired)) return false;
      const value = toApiDecimal(typed);
      if (value === null || isZero(value)) return false;
    } else if (!pile.expiresBeforeDue && !pile.expired) {
      return false;
    } else if (minDays && !pile.expired) {
      return false;
    }
    seen.add(pile.lotId);
    return true;
  });
  if (!lots.length) return null;
  return (
    <Stack spacing={1}>
      {lots.map((pile) => (
        <Alert key={pile.lotId} severity={byHand(pile) ? 'warning' : 'info'}>
          {byHand(pile) && pile.expired
            ? intl.formatMessage(
                KIND_WORDS.expiredByHand[minDays ? 'consignment' : 'loan'],
                { lot: <Reference>{pile.lotCode}</Reference> },
              )
            : byHand(pile) && minDays
              ? intl.formatMessage(
                  {
                    id: 'loans.handOver.fewerDaysByHand',
                    defaultMessage:
                      '{lots} has fewer than {days, plural, one {# day} other {# days}} left, which the store needs. Check with the store, or with whoever deals with it, before you hand it over. History and the paper will say so.',
                  },
                  {
                    lots: <Reference>{pile.lotCode}</Reference>,
                    days: minDays.days ?? 0,
                  },
                )
              : byHand(pile)
                ? intl.formatMessage(
                    {
                      id: 'loans.handOver.expiresBeforeDue',
                      defaultMessage:
                        '{lot} expires on {date}, before it is due back on {due}. It can still go.',
                    },
                    {
                      lot: <Reference>{pile.lotCode}</Reference>,
                      date: formatDay(pile.expiresAt ?? ''),
                      due: formatDay(due),
                    },
                  )
                : pile.expired
                  ? intl.formatMessage(
                      {
                        id: 'loans.handOver.notProposedExpired',
                        defaultMessage:
                          'Not proposed: {lot} has expired. Choose it by hand to send it, for repair or to be checked.',
                      },
                      { lot: <Reference>{pile.lotCode}</Reference> },
                    )
                  : intl.formatMessage(
                      {
                        id: 'loans.handOver.notProposed',
                        defaultMessage:
                          'Not proposed: {lot} expires {date}, before it is due back on {due}.',
                      },
                      {
                        lot: <Reference>{pile.lotCode}</Reference>,
                        date: formatDay(pile.expiresAt ?? ''),
                        due: formatDay(due),
                      },
                    )}
        </Alert>
      ))}
    </Stack>
  );
}

/**
 * Each lot a consignment record's proposal leaves out for the store's
 * minimum days left, once, above the proposal, with the days it has
 * (review 48; words ㉞), so nobody guesses why less is proposed. An
 * expired lot has its own line below.
 */
function LeftForStore({
  line,
  days,
}: {
  line: HandOverPlanLine;
  days: number;
}) {
  const intl = useIntl();
  const seen = new Set<string>();
  const left = line.piles.filter((pile) => {
    if (!pile.lotId || seen.has(pile.lotId)) return false;
    if (!pile.expiresBeforeDue || pile.expired || pile.asked) return false;
    seen.add(pile.lotId);
    return true;
  });
  if (!left.length) return null;
  return (
    <Stack spacing={1}>
      {left.map((pile) => (
        <Alert key={pile.lotId} severity="info">
          {intl.formatMessage(
            {
              id: 'loans.handOver.notProposedForStore',
              defaultMessage:
                'Not proposed: {lot} has {left, plural, one {# day} other {# days}} left, fewer than the {days} the store needs.',
            },
            {
              lot: <Reference>{pile.lotCode}</Reference>,
              left: daysUntil(pile.expiresAt ?? ''),
              days,
            },
          )}
        </Alert>
      ))}
    </Stack>
  );
}

/**
 * The lot asked for, where it does not cover the line at Take from
 * (S18a): one grey line, saying it holds none there and the lots above
 * are proposed in its place, or how many it holds and that the rest come
 * from other lots. The server's figures, never the browser's sums.
 */
function AskedLotNote({
  line,
  site,
}: {
  line: HandOverPlanLine;
  site: string;
}) {
  const intl = useIntl();
  const asked = line.askedLot;
  if (!asked || isZero(asked.rest)) return null;
  const lot = <Reference>{asked.lotCode}</Reference>;
  const place = <span translate="no">{site}</span>;
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {isZero(asked.held)
        ? intl.formatMessage(
            {
              id: 'loans.handOver.askedGone',
              defaultMessage:
                '{lot}, asked for, is no longer at {site}. The lots above are proposed in its place.',
            },
            { lot, site: place },
          )
        : intl.formatMessage(
            {
              id: 'loans.handOver.askedShort',
              defaultMessage:
                '{lot}, asked for, has only {held} at {site}. The other {rest} are proposed from other lots.',
            },
            {
              lot,
              site: place,
              held: displayQuantity(asked.held),
              rest: displayQuantity(asked.rest),
            },
          )}
    </Typography>
  );
}
