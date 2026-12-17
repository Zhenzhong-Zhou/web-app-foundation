import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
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
import {
  type FormEvent,
  Fragment,
  type ReactNode,
  useMemo,
  useState,
} from 'react';
import { defineMessages, type IntlShape, useIntl } from 'react-intl';

import type {
  LentRecordDetail,
  ReportedSale,
  ReportedSaleEnvelope,
  ReportSoldDto,
  ReportSoldLineDto,
  ReportSoldLot,
  ReportSoldLotDto,
  ReportSoldPlanEnvelope,
  ReportSoldPlanLine,
  ReportSoldSameReports,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { ListError } from '../components/list-error';
import { Reference } from '../components/reference';
import { listNameParts } from '../i18n/list-names';
import { LotPickTable } from '../inventory/lot-pick-table';
import { api, messageFor, withQuery } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import { fromScaled, sumDecimals, toScaled } from '../lib/decimal';
import {
  displayQuantity,
  fieldQuantity,
  formatDay,
  groupedNumberMessage,
  toApiDecimal,
} from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import { useDebouncedRead } from '../lib/use-debounced-read';
import {
  type FieldMessages,
  unreadableEntry,
  useFormCheck,
} from '../lib/use-form-check';
import { useIntoViewWhen } from '../lib/use-into-view-when';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { isMore, readQuantity } from '../supplier-returns/raise-body';
import { rem } from '../theme/rem';
import { ChosenCount } from './chosen-count';
import { lineRefused } from './line-refused';
import { quantitiesOf, RECORD_WORDS } from './words';

const FIELD = {
  number: 'report-sold-number',
  through: 'report-sold-through',
  next: 'report-sold-next',
};
const soldId = (index: number) => `report-sold-${index}-sold`;
const priceId = (index: number) => `report-sold-${index}-price`;
const lotId = (index: number, lot: number) => `report-sold-${index}-lot-${lot}`;
const lotKey = (lineId: string, lot: ReportSoldLot) =>
  `${lineId} ${lot.lotId ?? ''}`;

/** One of the record's lines as the dialog draws it, in the record's order. */
interface Row {
  index: number;
  line: ReportSoldPlanLine;
  /** The item's name, from the record's own line. */
  item: string;
}

/** What is typed on a line: Sold, and the price, null while proposed. */
interface Typed {
  sold: string;
  price: string | null;
}

/**
 * Where Report sold's prices come from, by the record's kind: the list
 * that applies, the store's own or the organization's default (Ⓒ).
 */
const FROM_PRICE_LIST = defineMessages<LentRecordKind>({
  consignment: {
    id: 'loans.reportSold.fromPriceList',
    defaultMessage:
      'Prices come from the price list that applies to this store and can be changed; an item not on it is left blank. Lots are taken earliest expiry first.',
  },
  loan: {
    id: 'loans.reportSold.fromPriceListLoan',
    defaultMessage:
      'Prices come from the price list that applies to this holder and can be changed; an item not on it is left blank. Lots are taken earliest expiry first.',
  },
});

/**
 * Sales up to's hint and its two refusals, of a store's report or a loan
 * holder's, chosen by the record's kind (second review 2-9; words ㊸, Ⓔ).
 */
const THROUGH = {
  help: defineMessages<LentRecordKind>({
    consignment: {
      id: 'loans.reportSold.soldThrough.help',
      defaultMessage: 'The last day the store’s report covers.',
    },
    loan: {
      id: 'loans.reportSold.soldThrough.helpLoan',
      defaultMessage: 'The last day the holder’s report covers.',
    },
  }),
  missing: defineMessages<LentRecordKind>({
    consignment: {
      id: 'loans.reportSold.soldThroughMissing',
      defaultMessage: 'Choose the last day the store’s report covers.',
    },
    loan: {
      id: 'loans.reportSold.soldThroughMissingLoan',
      defaultMessage: 'Choose the last day the holder’s report covers.',
    },
  }),
  later: defineMessages<LentRecordKind>({
    consignment: {
      id: 'loans.reportSold.soldThroughLater',
      defaultMessage:
        'Choose the last day the store’s report covers: today or an earlier day.',
    },
    loan: {
      id: 'loans.reportSold.soldThroughLaterLoan',
      defaultMessage:
        'Choose the last day the holder’s report covers: today or an earlier day.',
    },
  }),
};

/** The message after saving, as the invoice came out (CE11). */
const DONE = defineMessages<'drafted' | 'ask' | 'none'>({
  drafted: {
    id: 'loans.reportSold.done',
    defaultMessage:
      '{number}: {what} reported sold. Sale {order} is shipped, and a draft invoice is made.',
  },
  ask: {
    id: 'loans.reportSold.doneAsk',
    defaultMessage:
      '{number}: {what} reported sold. Sale {order} is shipped. An invoice is still to make: ask {names}.',
  },
  none: {
    id: 'loans.reportSold.doneNone',
    defaultMessage:
      '{number}: {what} reported sold. Sale {order} is shipped. An invoice is still to make.',
  },
});

/**
 * Report sold… (ADR-099, amended, R4; board 2's ③): what a store says it
 * sold of a consignment record, its own report number and the last day
 * the report covers; each line with what is still with them, Sold and its
 * price, proposed from the store's list as New order proposes it; Choose
 * the lots by hand, else the record's lots at the store are taken earliest
 * expiry first; and the next report due, moved forward where it changes
 * (CS8a). One save makes a confirmed sale, its shipment out of the
 * store's place and, for whoever may create invoices, a draft invoice
 * (CE11); a role that may not is told whom to ask before it saves. On a
 * loan a partner holds, the same dialog without the day (CQ6a): a report
 * never moves the day it is expected back.
 *
 * Three lines at their places: more than is still with them, refused at
 * its field; the same report number again (CE10), amber, asked of the
 * read as it is typed; a lot that has expired, amber, recorded as sold
 * all the same (CE4). Neither amber line refuses.
 *
 * It checks itself (useFormCheck), nothing sent until each field reads:
 * Sales up to no later than today, a price on each line sold, the next
 * report due today or later. A refusal from the server lands at its line,
 * by `loan_line_refused`'s line and lot (step 7). Focus on the store's
 * report number as it opens; after the save the page lands at its title.
 */
export function ReportSoldDialog({
  record,
  onClose,
  onReported,
}: {
  record: LentRecordDetail;
  onClose: () => void;
  onReported: () => Promise<void>;
}) {
  const intl = useIntl();
  const path = `/lent-records/${record.id}/report-sold`;
  // A loan's day is the day back, never a report's (CQ6a).
  const hasDay = record.kind === 'consignment';
  const {
    data,
    error: readError,
    reload,
  } = useResource<ReportSoldPlanEnvelope>(path);
  const plan = data?.reportSold ?? null;
  const today = organizationToday();

  const [reportNumber, setReportNumber] = useState('');
  const [soldThrough, setSoldThrough] = useState(today);
  // The day chosen; until then the record's, or none once it has passed
  // (CS31a): late, as the record's page reads it.
  const [chosenNext, setNext] = useState<string | null>(null);
  const passed = hasDay && record.daysLate !== null;
  const next = chosenNext ?? (passed ? '' : record.expectedBack);
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  // Each lot's figure, once Choose the lots by hand is pressed.
  const [picking, setPicking] = useState<Record<string, string> | null>(null);

  // The record's lines in its own order, each with what is with the store.
  const rows = useMemo<Row[]>(() => {
    if (!plan) return [];
    return record.lines
      .flatMap((recordLine) => {
        const line = plan.lines.find((one) => one.lineId === recordLine.id);
        return line ? [{ line, item: recordLine.description }] : [];
      })
      .map((row, index) => ({ ...row, index }));
  }, [plan, record.lines]);

  const fieldIds = useMemo(
    () => ({
      [FIELD.number]: FIELD.number,
      [FIELD.through]: FIELD.through,
      ...Object.fromEntries(
        rows.flatMap((row) => [
          [soldId(row.index), soldId(row.index)],
          [priceId(row.index), priceId(row.index)],
        ]),
      ),
      ...Object.fromEntries(
        rows.flatMap((row) =>
          row.line.lots.map((_, lot) => [
            lotId(row.index, lot),
            lotId(row.index, lot),
          ]),
        ),
      ),
      [FIELD.next]: FIELD.next,
    }),
    [rows],
  );
  const fields = useFormCheck<string>(fieldIds);
  const errors = fields.messages;

  // The same report number recorded before for this store (CE10), asked
  // of the read as it is typed; an answer to an older number is dropped.
  const asked = reportNumber.trim();
  const askedPath = asked ? withQuery(path, { reportNumber: asked }) : null;
  const answer = useDebouncedRead<ReportSoldPlanEnvelope>(
    askedPath ? { path: askedPath } : null,
  );
  const sameReports =
    askedPath && answer?.question.path === askedPath
      ? (answer.value?.reportSold.sameReports ?? null)
      : null;

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit<{ reportedSale: ReportedSale; what: string }>(
    () => onReported(),
    {
      success: ({ reportedSale, what }) =>
        doneWords(record.number, reportedSale, what, intl),
    },
  );
  // A refusal said at its line is not said again above the fields.
  const [atLine, setAtLine] = useState(false);

  function close() {
    if (submitting) return;
    reset();
    fields.reset();
    onClose();
  }

  const valueOf = (row: Row): Typed =>
    typed[row.line.lineId] ?? { sold: '', price: null };
  // Its day passed, the report names the next one unless it sells all
  // that is with the store, which closes the record (CS31a).
  const sellsAll =
    rows.length > 0 &&
    rows.every(
      (row) =>
        toScaled(valueOf(row).sold.trim() || '0') ===
        toScaled(row.line.stillWithThem),
    );
  const asksNext =
    passed && !sellsAll && (!next || next === record.expectedBack);
  // The day moved: its hint appears at the foot of the dialog's body, so
  // it is brought into view, never left under the buttons at Larger text
  // until scrolled (review 54).
  useIntoViewWhen(
    `${FIELD.next}-helper-text`,
    hasDay && !!next && next !== record.expectedBack,
  );
  const passedWords = intl.formatMessage(
    {
      id: 'loans.reportSold.dayPassed',
      defaultMessage: '{day} has passed. Choose the next report’s day.',
    },
    { day: formatDay(record.expectedBack) },
  );
  const priceOf = (row: Row): string =>
    valueOf(row).price ??
    (row.line.unitPrice === null ? '' : fieldQuantity(row.line.unitPrice));

  function change(row: Row, part: Partial<Typed>) {
    setTyped((current) => ({
      ...current,
      [row.line.lineId]: { ...valueOf(row), ...part },
    }));
    if ('sold' in part) fields.clear(soldId(row.index));
    if ('price' in part) fields.clear(priceId(row.index));
  }

  /** Each line's lots as typed by hand, or as the save would take them. */
  function lotsTaken(row: Row): { lot: ReportSoldLot; quantity: bigint }[] {
    if (picking) {
      return row.line.lots.map((lot) => ({
        lot,
        quantity:
          toScaled(
            toApiDecimal(picking[lotKey(row.line.lineId, lot)] ?? '') ?? '',
          ) ?? 0n,
      }));
    }
    const sold = readQuantity(valueOf(row).sold).value;
    return earliestFirst(row.line.lots, sold ? (toScaled(sold) ?? 0n) : 0n);
  }

  function chooseByHand() {
    // Each lot starts as the save would take it, as Hand over's does.
    setPicking(
      Object.fromEntries(
        rows.flatMap((row) =>
          lotsTaken(row).map(({ lot, quantity }) => [
            lotKey(row.line.lineId, lot),
            quantity > 0n ? fieldQuantity(fromScaled(quantity)) : '',
          ]),
        ),
      ),
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!plan) return;
    setAtLine(false);
    const found: FieldMessages<string> = {};
    const store = record.partnerName ?? '';

    if (unreadableEntry(FIELD.through)) {
      found[FIELD.through] = intl.formatMessage(WORDS.dayUnreadable);
    } else if (!soldThrough) {
      found[FIELD.through] = intl.formatMessage(THROUGH.missing[record.kind]);
    } else if (soldThrough > today) {
      found[FIELD.through] = intl.formatMessage(THROUGH.later[record.kind]);
    }

    /** A line's lots typed by hand, each at its field, adding up to Sold. */
    function pickedLots(row: Row, sold: string) {
      const taken: ReportSoldLotDto[] = [];
      let bad = false;
      row.line.lots.forEach((lot, position) => {
        const at = lotId(row.index, position);
        const one = readQuantity(picking?.[lotKey(row.line.lineId, lot)] ?? '');
        if (one.error) {
          found[at] = one.error;
          bad = true;
        } else if (one.value && isMore(one.value, lot.stillWithThem)) {
          found[at] = intl.formatMessage(WORDS.onlyWithStore, {
            count: displayQuantity(lot.stillWithThem),
            what: lot.lotCode ?? row.line.sku,
            store,
          });
          bad = true;
        } else if (one.value && lot.lotId) {
          taken.push({ lotId: lot.lotId, quantity: one.value });
        }
      });
      const chosen = sumDecimals(taken.map((one) => one.quantity)) ?? 0n;
      if (!bad && row.line.lots[0] && chosen !== toScaled(sold)) {
        found[lotId(row.index, 0)] = intl.formatMessage(
          {
            id: 'loans.reportSold.lotsAddUp',
            defaultMessage:
              'The lots chosen add up to {chosen}, not the {quantity} sold. Make them add up.',
          },
          {
            chosen: displayQuantity(fromScaled(chosen)),
            quantity: displayQuantity(sold),
          },
        );
      }
      return taken;
    }

    // The generated body's types (CLAUDE.md, "Client types"; review 30).
    const lines: ReportSoldLineDto[] = [];
    for (const row of rows) {
      const read = readQuantity(valueOf(row).sold);
      if (read.error) {
        found[soldId(row.index)] = read.error;
        continue;
      }
      if (!read.value) continue;
      if (isMore(read.value, row.line.stillWithThem)) {
        found[soldId(row.index)] = intl.formatMessage(WORDS.onlyWithStore, {
          count: displayQuantity(row.line.stillWithThem),
          what: row.line.sku,
          store,
        });
        continue;
      }
      const price = priceOf(row).trim();
      const unitPrice = price ? toApiDecimal(price) : null;
      if (!price) {
        found[priceId(row.index)] = intl.formatMessage({
          id: 'loans.reportSold.priceMissing',
          defaultMessage:
            'Type a price: a sale is priced before it is confirmed. Zero is a price.',
        });
      } else if (unitPrice === null) {
        found[priceId(row.index)] = groupedNumberMessage();
      } else if (toScaled(unitPrice) === null) {
        found[priceId(row.index)] = intl.formatMessage({
          id: 'loans.reportSold.priceInvalid',
          defaultMessage: 'Type the price as a number, such as 5.00.',
        });
      }
      const lots =
        picking && row.line.tracksLots ? pickedLots(row, read.value) : null;
      lines.push({
        lineId: row.line.lineId,
        quantity: read.value,
        unitPrice: unitPrice ?? '',
        ...(plan.currency && { currency: plan.currency }),
        ...(lots?.length && { lots }),
      });
    }
    if (!lines.length && rows[0] && !Object.keys(found).length) {
      found[soldId(rows[0].index)] = intl.formatMessage({
        id: 'loans.reportSold.nothingTyped',
        defaultMessage: 'Type how many the store sold, on one line at least.',
      });
    }

    if (!hasDay) {
      // No day to check.
    } else if (unreadableEntry(FIELD.next)) {
      found[FIELD.next] = intl.formatMessage(WORDS.dayUnreadable);
    } else if (asksNext) {
      found[FIELD.next] = passedWords;
    } else if (!next) {
      if (!passed) {
        found[FIELD.next] = intl.formatMessage({
          id: 'loans.consign.dayMissing',
          defaultMessage: 'Choose the day the store’s next report is due.',
        });
      }
    } else if (next !== record.expectedBack && next < today) {
      found[FIELD.next] = intl.formatMessage({
        id: 'loans.lend.dayPast',
        defaultMessage: 'Choose today or a later day.',
      });
    }
    if (!fields.check(found)) return;

    const what = quantitiesOf(
      lines.map((line) => ({
        quantity: line.quantity,
        what: rows.find((row) => row.line.lineId === line.lineId)!.line.sku,
      })),
      intl,
    );
    void submit(async () => {
      try {
        const { reportedSale } = await api<ReportedSaleEnvelope>(path, {
          method: 'POST',
          body: JSON.stringify({
            ...(asked && { reportNumber: asked }),
            soldThrough,
            ...(hasDay &&
              next &&
              next !== record.expectedBack && { expectedBack: next }),
            lines,
          } satisfies ReportSoldDto),
        });
        return { reportedSale, what };
      } catch (caught) {
        // Nothing saved: the refusal at the line it names, else above.
        const at = lineRefused(caught);
        const row = at && rows.find((one) => one.line.lineId === at.lineId);
        if (row) {
          const lot = row.line.lots.findIndex((one) => one.lotId === at.lotId);
          fields.refuse(
            picking && lot >= 0 ? lotId(row.index, lot) : soldId(row.index),
            messageFor(caught),
          );
          setAtLine(true);
        }
        throw caught;
      }
    });
  }

  const byHandOffered = rows.some((row) =>
    row.line.lots.some((lot) => lot.lotId),
  );
  const expired = rows.flatMap((row) =>
    lotsTaken(row)
      .filter(({ lot, quantity }) => lot.expired && quantity > 0n)
      .map(({ lot }) => ({ row, lot })),
  );

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'loans.reportSold.title',
              defaultMessage: 'Report sold · {number} · {store}',
            },
            {
              number: <Reference>{record.number}</Reference>,
              store: record.partnerName,
            },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {refusal && !atLine && <FormError message={refusal} />}
            <ListError error={readError} onRetry={() => void reload()} />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id={FIELD.number}
                autoFocus
                label={intl.formatMessage(
                  RECORD_WORDS.reportNumber[record.kind],
                )}
                value={reportNumber}
                onChange={(event) => setReportNumber(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                sx={{ maxWidth: { sm: rem(288) } }}
              />
              <TextField
                id={FIELD.through}
                type="date"
                required
                // Its day, never read as a quantity (review 53; ㊷, ㊸).
                label={intl.formatMessage({
                  id: 'loans.sales.soldThrough',
                  defaultMessage: 'Sales up to',
                })}
                value={soldThrough}
                onChange={(event) => {
                  setSoldThrough(event.target.value);
                  fields.clear(FIELD.through);
                }}
                error={!!errors[FIELD.through]}
                helperText={
                  errors[FIELD.through] ??
                  intl.formatMessage(THROUGH.help[record.kind])
                }
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { max: today },
                }}
                sx={{ maxWidth: { sm: rem(224) } }}
              />
            </Stack>
            {sameReports && (
              <Alert severity="warning">
                {sameReportWords(sameReports, asked, record.id, intl)}
              </Alert>
            )}

            {!plan && !readError && (
              <Skeleton variant="rounded" height={rem(160)} />
            )}
            {plan && (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>
                        {intl.formatMessage({
                          id: 'inventory.item',
                          defaultMessage: 'Item',
                        })}
                      </TableCell>
                      <TableCell align="right">
                        {intl.formatMessage({
                          id: 'loans.stillWithThem',
                          defaultMessage: 'Still with them',
                        })}
                      </TableCell>
                      <TableCell align="right">
                        {intl.formatMessage({
                          id: 'loans.col.sold',
                          defaultMessage: 'Sold',
                        })}
                      </TableCell>
                      <TableCell align="right">
                        {plan.currency
                          ? intl.formatMessage(
                              {
                                id: 'priceLists.unitPriceIn',
                                defaultMessage: 'Unit price ({currency})',
                              },
                              { currency: plan.currency },
                            )
                          : intl.formatMessage({
                              id: 'orders.unitPrice',
                              defaultMessage: 'Unit price',
                            })}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.line.lineId}>
                        <TableCell>
                          <Reference>{row.line.sku}</Reference>
                          <Typography
                            variant="body2"
                            sx={{ color: 'text.secondary' }}
                          >
                            {row.item}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {displayQuantity(row.line.stillWithThem)}
                        </TableCell>
                        <TableCell align="right" sx={{ width: rem(160) }}>
                          <TextField
                            id={soldId(row.index)}
                            size="small"
                            value={valueOf(row).sold}
                            onChange={(event) =>
                              change(row, { sold: event.target.value })
                            }
                            error={!!errors[soldId(row.index)]}
                            helperText={errors[soldId(row.index)]}
                            slotProps={{
                              htmlInput: {
                                inputMode: 'decimal',
                                maxLength: 19,
                                'aria-label': intl.formatMessage(
                                  {
                                    id: 'loans.reportSold.soldOf',
                                    defaultMessage: 'Sold of {sku}',
                                  },
                                  { sku: row.line.sku },
                                ),
                              },
                            }}
                            sx={{ minWidth: rem(120) }}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ width: rem(176) }}>
                          <TextField
                            id={priceId(row.index)}
                            size="small"
                            value={priceOf(row)}
                            onChange={(event) =>
                              change(row, { price: event.target.value })
                            }
                            error={!!errors[priceId(row.index)]}
                            helperText={errors[priceId(row.index)]}
                            slotProps={{
                              htmlInput: {
                                inputMode: 'decimal',
                                maxLength: 19,
                                'aria-label': intl.formatMessage(
                                  {
                                    id: 'loans.reportSold.priceOf',
                                    defaultMessage: 'Unit price of {sku}',
                                  },
                                  { sku: row.line.sku },
                                ),
                              },
                            }}
                            sx={{ minWidth: rem(120) }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {plan && !picking && (
              <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
                {expired.map(({ row, lot }) => (
                  <ExpiredLine key={lotKey(row.line.lineId, lot)} lot={lot} />
                ))}
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {/* Where prices come from, or that each is typed,
                      by whether a list applies to the store, its own or
                      the organization's default (review 51; second
                      review 2-8; words Ⓒ and Ⓓ). */}
                  {plan.hasPriceList
                    ? intl.formatMessage(FROM_PRICE_LIST[record.kind])
                    : intl.formatMessage(
                        {
                          id: 'loans.reportSold.noPriceList',
                          defaultMessage:
                            'No price list applies to {store}, so type each price. Lots are taken earliest expiry first.',
                        },
                        { store: record.partnerName },
                      )}
                </Typography>
                {byHandOffered && (
                  <Button variant="outlined" onClick={chooseByHand}>
                    {intl.formatMessage({
                      id: 'loans.handOver.byHand',
                      defaultMessage: 'Choose the lots by hand',
                    })}
                  </Button>
                )}
              </Stack>
            )}

            {plan &&
              picking &&
              rows
                .filter((row) => row.line.lots.some((lot) => lot.lotId))
                .map((row) => (
                  <Stack key={row.line.lineId} spacing={1}>
                    <Typography variant="h6" component="h3">
                      {row.item} <Reference>{row.line.sku}</Reference>
                    </Typography>
                    <LotPickTable
                      lots={row.line.lots.map((lot) => ({
                        ...lot,
                        code: lot.lotCode,
                        onHand: lot.stillWithThem,
                        expiry: lot.expiresAt ? ('date' as const) : null,
                      }))}
                      keyOf={(lot) => lotKey(row.line.lineId, lot)}
                      idOf={(lot) =>
                        lotId(
                          row.index,
                          row.line.lots.findIndex(
                            (one) => one.lotId === lot.lotId,
                          ),
                        )
                      }
                      values={picking}
                      onChange={(key, value) => {
                        setPicking((current) => ({
                          ...current,
                          [key]: value,
                        }));
                        fields.clear(
                          ...row.line.lots.map((_, lot) =>
                            lotId(row.index, lot),
                          ),
                        );
                      }}
                      held={intl.formatMessage({
                        id: 'loans.stillWithThem',
                        defaultMessage: 'Still with them',
                      })}
                      column={intl.formatMessage({
                        id: 'loans.col.sold',
                        defaultMessage: 'Sold',
                      })}
                      fieldLabel={(lot) =>
                        intl.formatMessage(
                          {
                            id: 'loans.reportSold.soldOfLot',
                            defaultMessage: 'Sold of lot {lot}',
                          },
                          { lot: lot.lotCode ?? '' },
                        )
                      }
                      takesExpired
                      errors={Object.fromEntries(
                        row.line.lots.flatMap((lot, position) => {
                          const message = errors[lotId(row.index, position)];
                          return message
                            ? [[lotKey(row.line.lineId, lot), message]]
                            : [];
                        }),
                      )}
                    />
                    <ChosenOf
                      row={row}
                      picking={picking}
                      sold={valueOf(row).sold}
                    />
                    {expired
                      .filter((one) => one.row === row)
                      .map(({ lot }) => (
                        <ExpiredLine
                          key={lotKey(row.line.lineId, lot)}
                          lot={lot}
                        />
                      ))}
                  </Stack>
                ))}

            {hasDay && (
              <TextField
                id={FIELD.next}
                type="date"
                required={!passed || !sellsAll}
                label={intl.formatMessage({
                  id: 'loans.nextReportDue',
                  defaultMessage: 'Next report due',
                })}
                value={next}
                onChange={(event) => {
                  setNext(event.target.value);
                  fields.clear(FIELD.next);
                }}
                error={!!errors[FIELD.next]}
                helperText={
                  errors[FIELD.next] ??
                  (asksNext
                    ? passedWords
                    : next && next !== record.expectedBack
                      ? intl.formatMessage(
                          {
                            id: 'loans.reportSold.dayChanged',
                            defaultMessage:
                              'It was {day}. The change is kept in History.',
                          },
                          { day: formatDay(record.expectedBack) },
                        )
                      : undefined)
                }
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { min: today },
                }}
                sx={{ maxWidth: rem(288) }}
              />
            )}

            {plan && (
              <Typography variant="body2">
                {intl.formatMessage(
                  {
                    id: 'loans.reportSold.whatSaving',
                    defaultMessage:
                      '{invoice, select, yes {Saving makes a confirmed sale, ships it from {place}, and makes a draft invoice.} other {Saving makes a confirmed sale and ships it from {place}.}}',
                  },
                  {
                    invoice: plan.invoiceMakers ? 'no' : 'yes',
                    place: <span translate="no">{plan.placeName}</span>,
                  },
                )}
              </Typography>
            )}
            {plan?.invoiceMakers && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {plan.invoiceMakers.length
                  ? intl.formatMessage(
                      {
                        id: 'loans.reportSold.noInvoiceAsk',
                        defaultMessage:
                          'Your role does not create invoices. The sale will say an invoice is still to make; ask {names}.',
                      },
                      {
                        names: intl.formatList(plan.invoiceMakers, {
                          type: 'disjunction',
                        }),
                      },
                    )
                  : intl.formatMessage({
                      id: 'loans.reportSold.noInvoice',
                      defaultMessage:
                        'Your role does not create invoices. The sale will say an invoice is still to make.',
                    })}
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          disabled={!plan}
          label={intl.formatMessage({
            id: 'loans.reportSold.action',
            defaultMessage: 'Report sold',
          })}
          pendingLabel={intl.formatMessage({
            id: 'loans.reportSold.pending',
            defaultMessage: 'Reporting…',
          })}
        />
      </form>
    </Dialog>
  );
}

const WORDS = defineMessages<'dayUnreadable' | 'onlyWithStore'>({
  dayUnreadable: {
    id: 'loans.lend.dayUnreadable',
    defaultMessage: 'Type the whole date.',
  },
  onlyWithStore: {
    id: 'loans.reportSold.onlyWithStore',
    defaultMessage:
      'Only {count} of {what} {count, select, 1 {is} other {are}} with {store}. Report no more than that sold.',
  },
});

/**
 * A line's lots as the save takes them with none chosen by hand: the
 * record's lots at the store earliest expiry first, as the read lists
 * them, an expired one first among them (CE4).
 */
function earliestFirst(
  lots: ReportSoldLot[],
  sold: bigint,
): { lot: ReportSoldLot; quantity: bigint }[] {
  let left = sold;
  return lots.map((lot) => {
    const still = toScaled(lot.stillWithThem) ?? 0n;
    const quantity = left < still ? left : still;
    left -= quantity;
    return { lot, quantity };
  });
}

/** An expired lot recorded as sold all the same (CE4): amber, not a refusal. */
function ExpiredLine({ lot }: { lot: ReportSoldLot }) {
  const intl = useIntl();
  return (
    <Alert severity="warning" sx={{ alignSelf: 'stretch' }}>
      {intl.formatMessage(
        {
          id: 'loans.reportSold.lotExpired',
          defaultMessage:
            'Lot {lot} expired on {day}. It is recorded as sold all the same.',
        },
        {
          lot: <Reference>{lot.lotCode}</Reference>,
          // Expired, so it has its day.
          day: formatDay(lot.expiresAt!),
        },
      )}
    </Alert>
  );
}

/**
 * How many of a line's Sold the lots chosen by hand hold, as typed: Hand
 * over's count line, too many or more to choose said (review 29; words ⑯
 * and ⑰).
 */
function ChosenOf({
  row,
  picking,
  sold,
}: {
  row: Row;
  picking: Record<string, string>;
  sold: string;
}) {
  const sum = sumDecimals(
    row.line.lots.map(
      (lot) => toApiDecimal(picking[lotKey(row.line.lineId, lot)] ?? '') ?? '-',
    ),
  );
  if (sum === null) return null;
  return <ChosenCount sum={sum} quantity={readQuantity(sold).value ?? '0'} />;
}

/**
 * The amber line for a report number recorded before for this store
 * (CE10, CS25a): an earlier sale on this record, whatever else has it,
 * names this record's sales and says to check it is not the same report
 * typed twice (review 52, words ㊶); every one on another record, which
 * ones, since one report may cover several (words ⑩), up to three named,
 * each with its record, then how many more.
 */
function sameReportWords(
  same: ReportSoldSameReports,
  asked: string,
  recordId: string,
  intl: IntlShape,
): ReactNode {
  const reference = <Reference>{asked}</Reference>;
  // An earlier sale on this same record, whatever else has the number:
  // the same report typed twice, most likely, so the line says to check,
  // naming this record's sales alone (review 52; words ㊶).
  const here = same.sales.filter((one) => one.lentRecordId === recordId);
  if (here.length) {
    const phrase = (index: number, code: (text: string) => ReactNode) =>
      intl.formatMessage(
        {
          id: 'loans.reportSold.sameReportHereSale',
          defaultMessage: 'on {day} as {order}',
        },
        {
          day: formatDay(here[index].recordedOn),
          order: code(here[index].orderNumber),
        },
      );
    return intl.formatMessage(
      {
        id: 'loans.reportSold.sameReportHere',
        defaultMessage:
          '{reference} was already recorded on this record: {sales}. Check that this is not the same report typed twice.',
      },
      {
        reference,
        sales: listNameParts(
          intl,
          here.map((_, index) => String(phrase(index, (text) => text))),
          { type: 'conjunction' },
          (_, index) => (
            <Fragment key={index}>
              {phrase(index, (code) => (
                <Reference>{code}</Reference>
              ))}
            </Fragment>
          ),
        ),
      },
    );
  }

  // Every one on another record of the store (words ⑩).
  const [first] = same.sales;
  if (same.sales.length === 1 && same.more === 0) {
    return intl.formatMessage(
      {
        id: 'loans.reportSold.sameReportOtherRecord',
        defaultMessage:
          '{reference} was already recorded for this store on {day}, as {order} on {record}. That is expected when one report covers several records.',
      },
      {
        reference,
        day: formatDay(first.recordedOn),
        order: <Reference>{first.orderNumber}</Reference>,
        record: <Reference>{first.recordNumber}</Reference>,
      },
    );
  }

  // Each sale as a phrase, drawn with its numbers as codes; the join reads
  // the same phrase as text.
  const sale = (index: number, code: (text: string) => ReactNode) => {
    const one = same.sales[index];
    return intl.formatMessage(
      {
        id: 'loans.reportSold.sameReportSale',
        defaultMessage: 'on {day} as {order} on {record}',
      },
      {
        day: formatDay(one.recordedOn),
        order: code(one.orderNumber),
        record: code(one.recordNumber),
      },
    );
  };
  const more =
    same.more > 0
      ? intl.formatMessage(
          {
            id: 'loans.reportSold.sameReportMore',
            defaultMessage: '{count, plural, one {# more} other {# more}}',
          },
          { count: same.more },
        )
      : null;
  const phrases = [
    ...same.sales.map((_, index) => String(sale(index, (text) => text))),
    ...(more ? [more] : []),
  ];
  return intl.formatMessage(
    {
      id: 'loans.reportSold.sameReports',
      defaultMessage:
        '{reference} was already recorded for this store: {sales}. That is expected when one report covers several records.',
    },
    {
      reference,
      sales: listNameParts(
        intl,
        phrases,
        { type: 'conjunction' },
        (text, index) => (
          <Fragment key={index}>
            {index < same.sales.length
              ? sale(index, (code) => <Reference>{code}</Reference>)
              : text}
          </Fragment>
        ),
      ),
    },
  );
}

/** The message after saving: the sale, and the draft invoice or whom to ask. */
function doneWords(
  number: string,
  reported: ReportedSale,
  what: string,
  intl: IntlShape,
): string {
  const values = { number, what, order: reported.orderNumber };
  if (!reported.invoiceMakers) return intl.formatMessage(DONE.drafted, values);
  return reported.invoiceMakers.length
    ? intl.formatMessage(DONE.ask, {
        ...values,
        names: intl.formatList(reported.invoiceMakers, { type: 'disjunction' }),
      })
    : intl.formatMessage(DONE.none, values);
}
