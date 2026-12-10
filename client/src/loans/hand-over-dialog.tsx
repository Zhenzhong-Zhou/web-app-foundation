import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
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
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  HandOverPile,
  HandOverPlanLine,
  LentRecordDetail,
  LentRecordEnvelope,
  LentRecordHandOverEnvelope,
  Location,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DialogFooter } from '../components/dialog-footer';
import { ExpiryChip } from '../components/expiry-chip';
import { FormError } from '../components/form-error';
import { LotLink } from '../components/lot-link';
import { usePdfLinks } from '../components/pdf-links';
import { Reference } from '../components/reference';
import { LotPickTable } from '../inventory/lot-pick-table';
import { placeName, placePaths } from '../inventory/stock-places';
import { api, messageFor, withQuery } from '../lib/api';
import { isZero } from '../lib/decimal';
import {
  displayQuantity,
  formatDay,
  formatQuantity,
  NO_VALUE,
  toApiDecimal,
} from '../lib/format';
import { type Question, useDebouncedRead } from '../lib/use-debounced-read';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { rem } from '../theme/rem';
import { holderName } from './words';

const pileKey = (lineId: string, pile: HandOverPile) =>
  `${lineId} ${pile.lotId ?? ''} ${pile.locationId}`;

const lineHeadingId = (lineId: string) => `hand-over-line-${lineId}`;

/**
 * A lent record not yet raised, as the Lend dialog holds it, for Raise and
 * hand over now (ADR-099, Q4b): the body Raise would send, and each line's
 * item named by its id.
 */
export interface HandOverDraft {
  body: {
    expectedBack: string;
    lines: { variantId: string; quantity: string; askedLotId?: string }[];
  } & Record<string, unknown>;
  items: Record<string, string>;
}

/** The proposal for a draft asked again after a refusal, by its attempt. */
type DraftQuestion = Question & { attempt: number };

/**
 * Where Hand over starts: the one site of our own, or the place it last
 * took from where it was undone (R3), else none until chosen.
 */
function firstPlace(
  record: LentRecordDetail | undefined,
  places: Location[],
): string {
  if (record?.fromLocationId) return record.fromLocationId;
  const sites = places.filter(
    (place) => place.type === 'site' && place.isActive,
  );
  return sites.length === 1 ? sites[0]!.id : '';
}

/**
 * Hand over (ADR-099, R3; the v2 board's right): Take from, a site or a
 * place inside one, our own; each line's lots and shelves as the server
 * proposes them, earliest expiry first, never an expired lot nor one that
 * expires before the day expected back, each left out named with why
 * (S6a, S11a); a line the lots that last cannot cover proposed short,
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
 * Once and whole: a refusal, less on a shelf or stock held for a sale or
 * issued to a run, is said under the line it names, nothing moved, the
 * proposal read again and focus on that line. Focus on Take from as it
 * opens (the interaction table's sixth row).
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
}: {
  onClose: () => void;
  /** After the save; with `draft`, the record it raised and handed over. */
  onHandedOver: (raised: LentRecordDetail | null) => Promise<void>;
} & (
  | { record: LentRecordDetail; draft?: undefined }
  | { record?: undefined; draft: HandOverDraft }
)) {
  const intl = useIntl();
  const can = useCan();
  const seesPlaces = can('locations.view');
  const pdf = usePdfLinks()(`/lent-records/${record?.id ?? ''}/pdf`);
  const { locations, answered } = useLocations(seesPlaces);
  const ours = locations.filter((place) => place.isActive);
  const pathOf = placePaths(locations);

  const [chosenFrom, setChosenFrom] = useState<string | null>(null);
  const fromLocationId =
    chosenFrom ?? (answered ? firstPlace(record, ours) : '');
  const [receivedBy, setReceivedBy] = useState(record?.receivedBy ?? '');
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
  const { data, loading, error, reload } = record
    ? recorded
    : {
        data: current?.value ?? null,
        loading: !current || current.question.attempt !== attempt,
        error: current && !current.value ? messageFor(current.failure) : null,
        reload: async () => setAttempt((count) => count + 1),
      };
  const plan =
    data?.handOver.fromLocationId === fromLocationId ? data.handOver : null;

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
    setByHand(
      Object.fromEntries(
        plan.lines.flatMap((line) =>
          line.piles.map((pile) => [
            pileKey(line.lineId, pile),
            isZero(pile.take) ? '' : formatQuantity(pile.take),
          ]),
        ),
      ),
    );
  }

  /** The line a refusal names, by its code or one of its lots'. */
  function lineNamed(message: string): string | null {
    const line = plan?.lines.find(
      (each) =>
        message.includes(each.sku) ||
        each.piles.some(
          (pile) => pile.lotCode && message.includes(pile.lotCode),
        ),
    );
    return line?.lineId ?? null;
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
    if (byHand) {
      for (const line of plan.lines) {
        for (const pile of line.piles) {
          const key = pileKey(line.lineId, pile);
          const text = byHand[key]?.trim() ?? '';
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
        message: shortWords(short, plan.expectedBack, intl),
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
        // Nothing moved: the shelves read again, the refusal at its line.
        const message = messageFor(caught);
        const lineId = lineNamed(message);
        if (lineId) {
          setLineRefusal({ lineId, message });
          focusLine(lineId);
        }
        void reload();
        throw caught;
      }
    });
  }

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
          <Stack spacing={2.5}>
            {refusal && !lineRefusal?.lineId && <FormError message={refusal} />}
            {lineRefusal && !lineRefusal.lineId && (
              <FormError message={lineRefusal.message} />
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {seesPlaces ? (
                <TextField
                  id="hand-over-from"
                  select
                  fullWidth
                  required
                  autoFocus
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
                    select: { displayEmpty: true },
                    inputLabel: { shrink: true },
                  }}
                >
                  <MenuItem value="" disabled>
                    {intl.formatMessage({
                      id: 'loans.handOver.chooseFrom',
                      defaultMessage: 'Choose where the goods leave from',
                    })}
                  </MenuItem>
                  {ours.map((place) => (
                    <MenuItem key={place.id} value={place.id}>
                      <span translate="no">
                        {place.type === 'site'
                          ? intl.formatMessage(
                              {
                                id: 'loans.handOver.wholeSite',
                                defaultMessage: '{place} · the whole site',
                              },
                              { place: pathOf(place.id) ?? place.name },
                            )
                          : (pathOf(place.id) ?? place.name)}
                      </span>
                    </MenuItem>
                  ))}
                </TextField>
              ) : (
                <Alert severity="info" sx={{ flex: 1 }}>
                  {intl.formatMessage({
                    id: 'locations.site.unreadable',
                    defaultMessage:
                      'You can’t see the organization’s locations, so you can’t choose one here.',
                  })}
                </Alert>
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
                helperText={intl.formatMessage({
                  id: 'loans.handOver.receivedBy.help',
                  defaultMessage: 'The name signed on the paper',
                })}
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
            </Stack>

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

            {loading && !plan && (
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
                      {byHand ? (
                        <LotPickTable
                          lots={line.piles.map((pile) => ({
                            ...pile,
                            code: pile.lotCode,
                          }))}
                          keyOf={(pile) => pileKey(line.lineId, pile)}
                          idOf={(pile) =>
                            pileFieldId(pileKey(line.lineId, pile))
                          }
                          shelf={(pile) => (
                            <span translate="no">{shelfName(pile)}</span>
                          )}
                          values={byHand}
                          onChange={(key, value) => {
                            setByHand((current) => ({
                              ...current,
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
                        <Proposed line={line} />
                      )}
                      <LineNotes
                        line={line}
                        due={plan.expectedBack}
                        chosen={byHand}
                      />
                      {!byHand && line.askedLot && (
                        <AskedLotNote
                          line={line}
                          site={
                            ours.find((place) => place.id === fromLocationId)
                              ?.name ?? NO_VALUE
                          }
                        />
                      )}
                      {!byHand && line.shortBy !== null && (
                        <Alert severity="warning">
                          {shortWords(line, plan.expectedBack, intl)}
                        </Alert>
                      )}
                    </Stack>
                  );
                })}

                {!byHand && (
                  <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <Typography
                      variant="body2"
                      sx={{ color: 'text.secondary' }}
                    >
                      {intl.formatMessage({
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
          disabled={!plan}
          start={
            // The paper is the record's, so there is none before it exists.
            record && (
              <Button
                variant="text"
                href={pdf.print}
                target="_blank"
                rel="noopener"
              >
                {intl.formatMessage({
                  id: 'loans.handOver.print',
                  defaultMessage: 'Print the paper',
                })}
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
  intl: ReturnType<typeof useIntl>,
): string {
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
    {
      id: 'loans.handOver.tooFewThere',
      defaultMessage:
        '{sku} is {short} short here. Edit the record first, choose another place, or wait for stock.',
    },
    { sku: line.sku, short: displayQuantity(line.shortBy ?? '0') },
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
 * the day back (E3), which can still go. The lot asked for is proposed as
 * one chosen by hand (S18a), so it has that amber line, never "Not
 * proposed".
 */
function LineNotes({
  line,
  due,
  chosen,
}: {
  line: HandOverPlanLine;
  due: string;
  chosen: Record<string, string> | null;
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
      if (!typed || !pile.expiresBeforeDue) return false;
      const value = toApiDecimal(typed);
      if (value === null || isZero(value)) return false;
    } else if (!pile.expiresBeforeDue && !pile.expired) {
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
          {byHand(pile)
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
