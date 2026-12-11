import {
  Box,
  Button,
  Link,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useMemo, useRef, useState } from 'react';
import { defineMessages, type IntlShape, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  BorrowedRecordDetail,
  BorrowedRecordEnvelope,
  BorrowedRecordLine,
  BorrowedRecordSettlement,
} from '../api/types.gen';
import { HistoryButton } from '../audit/history-button';
import { useCan } from '../auth/permissions';
import { CardLine } from '../components/card-line';
import { LabelledValue } from '../components/labelled-value';
import { type MoreAction, MoreMenu } from '../components/more-menu';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { Reference } from '../components/reference';
import { TableOrCards } from '../components/table-or-cards';
import { LoadFailure } from '../errors/load-failure';
import { placePaths } from '../inventory/stock-places';
import { NAV_LABELS } from '../layout/navigation';
import { displayQuantity, formatDay, NO_VALUE, SEPARATOR } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useRecordOpened } from '../lib/recent';
import { organizationDayOf } from '../lib/time-zone';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusEach, useFocusWhen } from '../lib/use-focus-when';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { COLOR_OF_TONE, STATUS_TONES } from '../theme/status';
import { BorrowedMoveDayDialog } from './borrowed-move-day-dialog';
import { type HistoryEntry, HistoryLine } from './history-line';
import { LateChip, Moved } from './late';
import { lateStatus } from './late-status';
import { UndoDialog } from './lent-record-dialogs';
import { RecordBorrowedDialog } from './record-borrowed-dialog';
import { SettleDialog, type Settling } from './settle-dialog';
import { borrowedPurposeWord, borrowedStatusWord } from './words';

/** Where Give back… would be, to a role without stock.move (#851). */
const NO_GIVE_BACK = defineMessages({
  ask: {
    id: 'loans.noGiveBack.ask',
    defaultMessage:
      'Your role does not include giving borrowed goods back. To do more, ask {names}.',
  },
  none: {
    id: 'loans.noGiveBack.none',
    defaultMessage: 'Your role does not include giving borrowed goods back.',
  },
});

/** Where Lost or damaged here… would be, without stock.adjust. */
const NO_LOST = defineMessages({
  ask: {
    id: 'loans.noLostOrDamaged.ask',
    defaultMessage:
      'Your role does not include recording borrowed goods lost or damaged here. To do that, ask {names}.',
  },
  none: {
    id: 'loans.noLostOrDamaged.none',
    defaultMessage:
      'Your role does not include recording borrowed goods lost or damaged here.',
  },
});

/** A correction the page opens over itself, one at a time (S19a). */
type Correcting =
  'edit' | 'moveDay' | 'cancel' | 'undoGiveBack' | 'undoLostOrDamaged';

/**
 * One borrowed record (ADR-099, R7; v1's fifth board, the middle):
 * another party's goods kept here, never in stock (Q2a). Its status and,
 * while borrowed and past its day, how many of the organization's days
 * late, as its list says it (#479); whose they are, why, the day to give
 * them back, their condition on arrival, their reference and a contact;
 * its lines, each with what was borrowed, given back, lost or damaged
 * here and is still here, its lot or serial and where it is kept; and
 * History. While borrowed, Give back… for whoever moves stock, and under
 * More, Lost or damaged here… for whoever corrects counts (A3); a role
 * without either is told whom to ask (#851). Under More too, the v5
 * board's corrections (S19a), each in History: Edit… and Move the day…
 * while borrowed; Undo the last give-back and Undo lost or damaged, each
 * naming what it undoes, on a closed record too; and Cancel record…,
 * greyed with its reason once something stands given back or lost. Each
 * undo and Cancel ask why first. Undo lost or damaged is stock.adjust's,
 * the rest stock.move's.
 */
export function BorrowedRecordPage() {
  const intl = useIntl();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const can = useCan();

  const { data, error, failure, loading, reload } =
    useResource<BorrowedRecordEnvelope>(`/borrowed-records/${id}`);
  const record = data?.borrowedRecord ?? null;
  useRecordOpened('borrowedRecord', id, record !== null);
  const showSkeleton = useDelayedFlag(loading);
  const [settling, setSettling] = useState<Settling | null>(null);
  const [correcting, setCorrecting] = useState<Correcting | null>(null);

  // Just recorded: focus on its title, where the page begins (ADR-099's
  // table, Record borrowed goods' row); after each save, the same.
  const title = useRef<HTMLHeadingElement>(null);
  const recorded =
    typeof location.state === 'object' &&
    location.state !== null &&
    'recorded' in location.state;
  useFocusWhen(title, recorded && record !== null);
  const [landed, setLanded] = useState(0);
  useFocusEach(title, landed);

  const listLabel = intl.formatMessage(NAV_LABELS.lentAndBorrowed);
  const list = '/lent-records?tab=borrowed';

  if (!record) {
    if (error) {
      return (
        <LoadFailure
          failure={failure}
          message={error}
          missingTitle={intl.formatMessage({
            id: 'status.missing.borrowedRecord',
            defaultMessage: 'This borrowed record doesn’t exist',
          })}
          list={{ to: list, label: listLabel }}
          onRetry={() => void reload()}
        />
      );
    }
    return showSkeleton ? <Skeleton height={240} /> : null;
  }

  const borrowed = record.status === 'borrowed';
  const canMove = can('stock.move');
  const canAdjust = can('stock.adjust');

  /** After a save: the dialog closes, then the page reads again at its title. */
  async function settled() {
    setSettling(null);
    setCorrecting(null);
    await reload();
    setLanded((count) => count + 1);
  }

  // The last give-back still standing, and the last lost or damaged: what
  // each undo names (the settlements come the last first).
  const standing = record.settlements.filter((part) => !part.undoneAt);
  const lastGiveBack =
    standing.find((part) => part.outcome === 'given_back') ?? null;
  const lastLost =
    standing.find((part) => part.outcome === 'lost_or_damaged') ?? null;

  const more: MoreAction[] = [
    ...(borrowed && canMove
      ? [
          {
            label: intl.formatMessage({
              id: 'loans.borrowed.edit.open',
              defaultMessage: 'Edit…',
            }),
            onSelect: () => setCorrecting('edit'),
          },
          {
            label: intl.formatMessage({
              id: 'loans.moveDay.open',
              defaultMessage: 'Move the day…',
            }),
            onSelect: () => setCorrecting('moveDay'),
          },
        ]
      : []),
    ...(borrowed && canAdjust
      ? [
          {
            label: intl.formatMessage({
              id: 'loans.lostOrDamaged.open',
              defaultMessage: 'Lost or damaged here…',
            }),
            onSelect: () => setSettling('lostOrDamaged'),
          },
        ]
      : []),
    ...(lastGiveBack && canMove
      ? [
          {
            label: intl.formatMessage(UNDO.giveBack),
            detail: undoneWhat(lastGiveBack, record, intl),
            onSelect: () => setCorrecting('undoGiveBack'),
          },
        ]
      : []),
    ...(lastLost && canAdjust
      ? [
          {
            label: intl.formatMessage(UNDO.lost),
            detail: undoneWhat(lastLost, record, intl),
            onSelect: () => setCorrecting('undoLostOrDamaged'),
          },
        ]
      : []),
    ...(record.status !== 'cancelled' && canMove
      ? [
          {
            label: intl.formatMessage({
              id: 'loans.borrowed.cancel.open',
              defaultMessage: 'Cancel record…',
            }),
            onSelect: () => setCorrecting('cancel'),
            // Greyed with its reason, as the v5 board draws it.
            unavailable:
              standing.length > 0
                ? intl.formatMessage(
                    {
                      id: 'loans.borrowed.cancel.unavailable',
                      defaultMessage:
                        '{given, select, yes {Not after anything is given back} other {Not after anything is lost or damaged}}',
                    },
                    { given: lastGiveBack ? 'yes' : 'no' },
                  )
                : undefined,
          },
        ]
      : []),
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[{ label: listLabel, to: list }]}
        title={record.number}
        headingRef={title}
        status={[
          {
            label: borrowedStatusWord(record.status),
            color: COLOR_OF_TONE[STATUS_TONES.borrowedRecord[record.status]],
          },
          ...lateStatus(record.daysLate, intl),
        ]}
        subtitle={<Subtitle record={record} />}
        actions={
          <>
            <HistoryButton resourceId={record.id} />
            {/* Its paper, no prices, for whoever may see it (R14). */}
            {record.status !== 'cancelled' && (
              <PdfActions path={`/borrowed-records/${record.id}/pdf`} />
            )}
            <MoreMenu actions={more} />
            {borrowed && canMove && (
              <Button onClick={openDialog(() => setSettling('giveBack'))}>
                {intl.formatMessage({
                  id: 'loans.giveBack.open',
                  defaultMessage: 'Give back…',
                })}
              </Button>
            )}
          </>
        }
      />

      {borrowed && !canMove && <WhomToAskRead {...NO_GIVE_BACK} />}
      {borrowed && canMove && !canAdjust && <WhomToAskRead {...NO_LOST} />}

      <Fields record={record} />

      <Lines record={record} />

      <History record={record} />

      {settling && (
        <SettleDialog
          settling={settling}
          record={record}
          onClose={() => setSettling(null)}
          onSettled={settled}
        />
      )}
      {correcting === 'edit' && (
        <RecordBorrowedDialog
          record={record}
          onClose={() => setCorrecting(null)}
          onSaved={settled}
        />
      )}
      {correcting === 'moveDay' && (
        <BorrowedMoveDayDialog
          record={record}
          onClose={() => setCorrecting(null)}
          onMoved={settled}
        />
      )}
      {correcting === 'cancel' && (
        <UndoDialog
          title={intl.formatMessage(
            { id: 'loans.cancel.title', defaultMessage: 'Cancel {number}?' },
            { number: record.number },
          )}
          notice={intl.formatMessage({
            id: 'loans.borrowed.cancel.notice',
            defaultMessage:
              'Nothing on it is given back or lost. It stays on record, marked cancelled.',
          })}
          label={intl.formatMessage({
            id: 'loans.borrowed.cancel.action',
            defaultMessage: 'Cancel record',
          })}
          path={`/borrowed-records/${record.id}/cancel`}
          success={intl.formatMessage(
            { id: 'loans.cancelled', defaultMessage: '{number} cancelled' },
            { number: record.number },
          )}
          words={{
            missing: intl.formatMessage({
              id: 'loans.borrowed.cancel.reasonMissing',
              defaultMessage: 'Say why it is cancelled.',
            }),
            pending: intl.formatMessage({
              id: 'loans.cancel.pending',
              defaultMessage: 'Cancelling…',
            }),
            keep: intl.formatMessage({
              id: 'loans.borrowed.cancel.keep',
              defaultMessage: 'Keep the record',
            }),
          }}
          onClose={() => setCorrecting(null)}
          onUndone={settled}
        />
      )}
      {correcting === 'undoGiveBack' && lastGiveBack && (
        <UndoDialog
          title={intl.formatMessage(
            {
              id: 'loans.undoGiveBack.title',
              defaultMessage: 'Undo the last give-back · {number}',
            },
            { number: record.number },
          )}
          notice={intl.formatMessage(
            {
              id: 'loans.undoGiveBack.notice',
              defaultMessage:
                '{what} count as here again, and Still here reads as before. Give back… then records it again.',
            },
            { what: undoneWhat(lastGiveBack, record, intl) },
          )}
          label={intl.formatMessage(UNDO.giveBack)}
          path={`/borrowed-records/${record.id}/undo-give-back`}
          body={{ settlementId: lastGiveBack.id }}
          success={intl.formatMessage({
            id: 'loans.undoGiveBack.done',
            defaultMessage: 'Give-back undone. The goods count as here again.',
          })}
          onClose={() => setCorrecting(null)}
          onUndone={settled}
        />
      )}
      {correcting === 'undoLostOrDamaged' && lastLost && (
        <UndoDialog
          title={intl.formatMessage(
            {
              id: 'loans.undoLost.title',
              defaultMessage: 'Undo lost or damaged · {number}',
            },
            { number: record.number },
          )}
          notice={intl.formatMessage(
            {
              id: 'loans.undoLost.notice',
              defaultMessage:
                '{what} count as here again, and Still here reads as before. What happened stays in History.',
            },
            { what: undoneWhat(lastLost, record, intl) },
          )}
          label={intl.formatMessage(UNDO.lost)}
          path={`/borrowed-records/${record.id}/undo-lost-or-damaged`}
          body={{ settlementId: lastLost.id }}
          success={intl.formatMessage({
            id: 'loans.undoLost.done',
            defaultMessage:
              'Lost or damaged undone. The goods count as here again.',
          })}
          onClose={() => setCorrecting(null)}
          onUndone={settled}
        />
      )}
    </Stack>
  );
}

/** The two undos' names, in the menu and on their buttons (the v5 board). */
const UNDO = defineMessages({
  giveBack: {
    id: 'loans.undoGiveBack.action',
    defaultMessage: 'Undo the last give-back',
  },
  lost: {
    id: 'loans.undoLost.action',
    defaultMessage: 'Undo lost or damaged',
  },
});

/** The code or the words of each line a part settled, and how many. */
function partWhat(
  part: BorrowedRecordSettlement,
  record: BorrowedRecordDetail,
  intl: IntlShape,
): string {
  const said = new Map(record.lines.map((line) => [line.id, line]));
  return intl.formatList(
    part.lines.map((each) => {
      const line = said.get(each.lineId);
      return intl.formatMessage(
        { id: 'loans.undo.pile', defaultMessage: '{quantity} of {what}' },
        {
          quantity: displayQuantity(each.quantity),
          what: line?.sku ?? line?.description ?? NO_VALUE,
        },
      );
    }),
  );
}

/**
 * What a give-back or a lost or damaged part settled, as its undo names
 * it: "Dec 8, 2026, 1 of Moisture analyser, model MA-50".
 */
function undoneWhat(
  part: BorrowedRecordSettlement,
  record: BorrowedRecordDetail,
  intl: IntlShape,
): string {
  return intl.formatMessage(
    { id: 'loans.undo.what', defaultMessage: '{date}, {what}' },
    {
      date: formatDay(organizationDayOf(part.recordedAt)),
      what: partWhat(part, record, intl),
    },
  );
}

/** Whose they are, a link to the partner's page; why; who recorded it when. */
function Subtitle({ record }: { record: BorrowedRecordDetail }) {
  const intl = useIntl();
  const can = useCan();
  return (
    <>
      {can('partners.view') ? (
        <Link component={RouterLink} to={`/partners/${record.partnerId}`}>
          {record.partnerName}
        </Link>
      ) : (
        record.partnerName
      )}
      {SEPARATOR}
      {borrowedPurposeWord(record.purpose)}
      {SEPARATOR}
      {intl.formatMessage(
        {
          id: 'loans.borrowed.recordedOnBy',
          defaultMessage: 'recorded {date} by {name}',
        },
        {
          date: formatDay(organizationDayOf(record.createdAt)),
          name: record.recordedByName,
        },
      )}
    </>
  );
}

/**
 * From, Why, Give back by with how late, Condition on arrival (E6),
 * Contact, Their reference; the note.
 *
 * Its labelled values are a copy of the lent record page's, kept so (review
 * 52): each record names different parts. Extracted with the loans' other
 * copies, filed for branch 4.
 */
function Fields({ record }: { record: BorrowedRecordDetail }) {
  const intl = useIntl();
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(auto-fill, minmax(14rem, 1fr))',
        },
        gap: 2,
      }}
    >
      <LabelledValue
        label={intl.formatMessage({ id: 'loans.from', defaultMessage: 'From' })}
        value={record.partnerName}
      />
      <LabelledValue
        label={intl.formatMessage({ id: 'loans.why', defaultMessage: 'Why' })}
        value={borrowedPurposeWord(record.purpose)}
      />
      <LabelledValue
        label={intl.formatMessage({
          id: 'loans.giveBackBy',
          defaultMessage: 'Give back by',
        })}
        value={
          <>
            {formatDay(record.giveBackBy)}
            <LateChip days={record.daysLate} />
            <Moved times={record.dayMoves.length} />
          </>
        }
      />
      <LabelledValue
        label={intl.formatMessage({
          id: 'loans.conditionOnArrival',
          defaultMessage: 'Condition on arrival',
        })}
        value={record.conditionOnArrival ?? NO_VALUE}
      />
      <LabelledValue
        label={intl.formatMessage({
          id: 'loans.contact',
          defaultMessage: 'Contact',
        })}
        value={record.contact ?? NO_VALUE}
      />
      <LabelledValue
        label={intl.formatMessage({
          id: 'loans.theirReference',
          defaultMessage: 'Their reference',
        })}
        value={record.theirReference ?? NO_VALUE}
      />
      {record.note && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'inventory.note',
            defaultMessage: 'Note',
          })}
          value={record.note}
        />
      )}
    </Box>
  );
}

/**
 * Its lines (v1's fifth board): what each is, its lot or serial and where
 * it is kept; Borrowed, Given back, Lost or damaged and Still here, the
 * server's figures; and that none of it is ours.
 */
function Lines({ record }: { record: BorrowedRecordDetail }) {
  const intl = useIntl();
  const { locations } = useLocations(useCan()('locations.view'));
  const pathOf = useMemo(() => placePaths(locations), [locations]);
  const columns = [
    intl.formatMessage({
      id: 'loans.col.borrowed',
      defaultMessage: 'Borrowed',
    }),
    intl.formatMessage({
      id: 'loans.col.givenBack',
      defaultMessage: 'Given back',
    }),
    intl.formatMessage({
      id: 'loans.col.lostOrDamaged',
      defaultMessage: 'Lost or damaged',
    }),
    intl.formatMessage({ id: 'loans.stillHere', defaultMessage: 'Still here' }),
  ];

  const figures = (line: BorrowedRecordLine) => [
    line.quantity,
    line.givenBack,
    line.lostOrDamaged,
    line.stillHere,
  ];
  // On a phone, each line a card, its figures label by value, so Still
  // here is never off the screen (review 35).
  const cards = (
    <Paper variant="outlined">
      <Stack component="ul" sx={{ m: 0, p: 0 }}>
        {record.lines.map((line) => (
          <Box
            component="li"
            key={line.id}
            sx={{
              listStyle: 'none',
              p: 2,
              '& + &': { borderTop: 1, borderColor: 'divider' },
            }}
          >
            <Stack spacing={1}>
              <Typography>
                <WhatCell line={line} place={pathOf(line.locationId)} />
              </Typography>
              {figures(line).map((figure, index) => (
                <CardLine key={columns[index]} label={columns[index]!}>
                  {displayQuantity(figure)}
                </CardLine>
              ))}
            </Stack>
          </Box>
        ))}
      </Stack>
    </Paper>
  );

  return (
    <Stack spacing={1}>
      <TableOrCards
        loading={false}
        cards={cards}
        table={
          <Paper variant="outlined">
            <TableContainer>
              <Table
                size="small"
                aria-label={intl.formatMessage(
                  {
                    id: 'loans.borrowed.lines',
                    defaultMessage: 'Goods on {number}',
                  },
                  { number: record.number },
                )}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>
                      {intl.formatMessage({
                        id: 'loans.borrowed.what',
                        defaultMessage: 'What',
                      })}
                    </TableCell>
                    {columns.map((column) => (
                      <TableCell key={column} align="right">
                        {column}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {record.lines.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>
                        <WhatCell line={line} place={pathOf(line.locationId)} />
                      </TableCell>
                      <TableCell align="right">
                        {displayQuantity(line.quantity)}
                      </TableCell>
                      <TableCell align="right">
                        {displayQuantity(line.givenBack)}
                      </TableCell>
                      <TableCell align="right">
                        {displayQuantity(line.lostOrDamaged)}
                      </TableCell>
                      <TableCell align="right">
                        {displayQuantity(line.stillHere)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        }
      />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {intl.formatMessage({
          id: 'loans.borrowed.notOurs',
          defaultMessage: 'Not yours: not in Stock, On hand or Stock value.',
        })}
      </Typography>
    </Stack>
  );
}

/** "Moisture analyser, model MA-50", and under it "SN 48-2231 · kept at Main › Lab bench". */
function WhatCell({
  line,
  place,
}: {
  line: BorrowedRecordLine;
  place: string | null;
}) {
  const intl = useIntl();
  const under = [
    line.lotOrSerial,
    place &&
      intl.formatMessage(
        { id: 'loans.borrowed.keptAtPlace', defaultMessage: 'kept at {place}' },
        { place },
      ),
  ].filter((part): part is string => !!part);
  return (
    <>
      {line.description}
      {line.sku && (
        <>
          {' '}
          <Reference>{line.sku}</Reference>
        </>
      )}
      {under.length > 0 && (
        <Typography
          component="span"
          variant="body2"
          sx={{ display: 'block', color: 'text.secondary' }}
        >
          {under.join(SEPARATOR)}
        </Typography>
      )}
    </>
  );
}

/**
 * History: recorded, each part given back, and each lost or damaged here
 * with what happened and the day the owner was told; each Move the day…,
 * each undo and a cancel with why (S19a); the newest first, each with its
 * day and whoever did it. A part undone stays, greyed with "undone" after
 * it, as on a lent record's page (S29a).
 */
function History({ record }: { record: BorrowedRecordDetail }) {
  const intl = useIntl();
  const entries: HistoryEntry[] = [
    {
      key: 'recorded',
      at: record.createdAt,
      text: intl.formatMessage(
        { id: 'loans.history.recorded', defaultMessage: 'Recorded · {name}' },
        { name: record.recordedByName },
      ),
    },
  ];
  for (const settlement of record.settlements) {
    const what = partWhat(settlement, record, intl);
    entries.push({
      key: settlement.id,
      at: settlement.recordedAt,
      undone: Boolean(settlement.undoneAt),
      text:
        settlement.outcome === 'lost_or_damaged'
          ? intl.formatMessage(
              {
                id: 'loans.history.lostOrDamaged',
                defaultMessage:
                  'Lost or damaged here, {what}: “{happened}”; owner told {told} · {name}',
              },
              {
                what,
                happened: settlement.whatHappened ?? '',
                told: settlement.ownerToldOn
                  ? formatDay(settlement.ownerToldOn)
                  : NO_VALUE,
                name: settlement.recordedByName,
              },
            )
          : intl.formatMessage(
              {
                id: 'loans.history.gaveBack',
                defaultMessage: 'Gave back {what} · {name}',
              },
              { what, name: settlement.recordedByName },
            ),
    });
    if (settlement.undoneAt) {
      entries.push({
        key: `undone-${settlement.id}`,
        at: settlement.undoneAt,
        text: intl.formatMessage(
          {
            id: 'loans.history.settlementUndone',
            defaultMessage:
              '{outcome, select, lost_or_damaged {Lost or damaged undone} other {Give-back undone}}, {what}: “{reason}” · {name}',
          },
          {
            outcome: settlement.outcome,
            what,
            reason: settlement.undoReason ?? '',
            name: settlement.undoneByName ?? NO_VALUE,
          },
        ),
      });
    }
  }
  record.dayMoves.forEach((move, index) =>
    entries.push({
      key: `move-${index}`,
      at: move.movedAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.giveBackMoved',
          defaultMessage:
            'Give back by moved from {from} to {to}: “{reason}” · {name}',
        },
        {
          from: formatDay(move.fromDay),
          to: formatDay(move.toDay),
          reason: move.reason,
          name: move.movedByName,
        },
      ),
    }),
  );
  if (record.cancelledAt) {
    entries.push({
      key: 'cancelled',
      at: record.cancelledAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.cancelledWhy',
          defaultMessage: 'Cancelled: “{reason}” · {name}',
        },
        {
          reason: record.cancelReason ?? '',
          name: record.cancelledByName ?? NO_VALUE,
        },
      ),
    });
  }
  entries.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <Stack spacing={1} component="section" aria-labelledby="borrowed-history">
      <Typography id="borrowed-history" variant="h6" component="h2">
        {intl.formatMessage({ id: 'loans.history', defaultMessage: 'History' })}
      </Typography>
      <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
        {entries.map((entry) => (
          <HistoryLine key={entry.key} entry={entry} />
        ))}
      </Stack>
    </Stack>
  );
}
