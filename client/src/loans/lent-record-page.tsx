import {
  Alert,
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
import { type ReactNode, useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  LentRecordDetail,
  LentRecordEnvelope,
  LentRecordLine,
} from '../api/types.gen';
import { HistoryButton } from '../audit/history-button';
import { useCan } from '../auth/permissions';
import { ExpiryChip } from '../components/expiry-chip';
import { LabelledValue } from '../components/labelled-value';
import { LotLink } from '../components/lot-link';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import { LoadFailure } from '../errors/load-failure';
import { NAV_LABELS } from '../layout/navigation';
import { isZero } from '../lib/decimal';
import { displayQuantity, formatDay, NO_VALUE, SEPARATOR } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useRecordOpened } from '../lib/recent';
import { organizationDayOf } from '../lib/time-zone';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusEach, useFocusWhen } from '../lib/use-focus-when';
import { useResource } from '../lib/use-resource';
import { isMore } from '../supplier-returns/raise-body';
import { COLOR_OF_TONE, STATUS_TONES } from '../theme/status';
import { HandOverDialog } from './hand-over-dialog';
import { LateChip, Moved } from './late';
import { LendDialog } from './lend-dialog';
import {
  CancelLentRecordDialog,
  ReceivedByDialog,
} from './lent-record-dialogs';
import { holderName, lentPurposeWord, lentStatusWord } from './words';

/** Where Hand over…, Edit and Cancel would be, to a role without stock.move. */
const NO_LEND = defineMessages({
  ask: {
    id: 'loans.noLend.ask',
    defaultMessage:
      'Your role does not include lending goods or handing them over. To do more, ask {names}.',
  },
  none: {
    id: 'loans.noLend.none',
    defaultMessage:
      'Your role does not include lending goods or handing them over.',
  },
});

/**
 * One lent record (ADR-099, R2, R3, R8; the v1 record board, the v2
 * board's lots at hand-over): its status and, while lent and past its
 * day, how many of the organization's days late, as its list says it
 * (#479); who holds it, why, the day expected back and how often it
 * moved, the contact, their reference, the hand-over and Received by; its
 * lines, each item with what is free now before hand-over, each lot after
 * with Lent, Back, Closed and Still with them; and History. Print, its
 * paper, Goods on loan (R9). To hand over, whoever moves stock may Edit,
 * Cancel and Hand over…; a role without that right is told whom to ask
 * (#851). Take back, Close, Move the day and the undos are step 16's.
 */
export function LentRecordPage() {
  const intl = useIntl();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const can = useCan();

  const { data, error, failure, loading, reload } =
    useResource<LentRecordEnvelope>(`/lent-records/${id}`);
  const record = data?.lentRecord ?? null;
  useRecordOpened('lentRecord', id, record !== null);
  const showSkeleton = useDelayedFlag(loading);
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [handingOver, setHandingOver] = useState(false);
  const [correcting, setCorrecting] = useState(false);

  // Just raised: focus on its title, where the page begins (ADR-099's
  // table, the third row).
  const title = useRef<HTMLHeadingElement>(null);
  const raised =
    typeof location.state === 'object' &&
    location.state !== null &&
    'raised' in location.state;
  useFocusWhen(title, raised && record !== null);
  const [landed, setLanded] = useState(0);
  useFocusEach(title, landed);

  const listLabel = intl.formatMessage(NAV_LABELS.lentAndBorrowed);

  if (!record) {
    if (error) {
      return (
        <LoadFailure
          failure={failure}
          message={error}
          missingTitle={intl.formatMessage({
            id: 'status.missing.lentRecord',
            defaultMessage: 'This lent record doesn’t exist',
          })}
          list={{ to: '/lent-records', label: listLabel }}
          onRetry={() => void reload()}
        />
      );
    }
    return showSkeleton ? <Skeleton height={240} /> : null;
  }

  const toHandOver = record.status === 'to_hand_over';
  const canMove = can('stock.move');
  const partlyBack =
    record.status === 'lent' && record.lines.some((line) => !isZero(line.back));

  /**
   * After an action that changes the record: read again, then focus at its
   * title, since the button pressed has gone with the old status; once its
   * dialog has left the page, so the dialog's own focus does not take it.
   */
  async function reloadAtTitle() {
    await reload();
    setLanded((count) => count + 1);
  }

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[{ label: listLabel, to: '/lent-records' }]}
        title={record.number}
        headingRef={title}
        status={{
          label: lentStatusWord(record.status, partlyBack),
          color: COLOR_OF_TONE[STATUS_TONES.lentRecord[record.status]],
        }}
        beside={<LateChip days={record.daysLate} />}
        subtitle={<Subtitle record={record} />}
        actions={
          <>
            <HistoryButton resourceId={record.id} />
            {/* Its paper, no prices, for whoever may see it (R9). */}
            {record.status !== 'cancelled' && (
              <PdfActions path={`/lent-records/${record.id}/pdf`} />
            )}
            {toHandOver && canMove && (
              <Button
                variant="text"
                color="error"
                onClick={openDialog(() => setCancelling(true))}
              >
                {intl.formatMessage({
                  id: 'loans.cancel.action',
                  defaultMessage: 'Cancel record',
                })}
              </Button>
            )}
            {toHandOver && canMove && (
              <Button
                variant="outlined"
                onClick={openDialog(() => setEditing(true))}
              >
                {intl.formatMessage({
                  id: 'common.edit',
                  defaultMessage: 'Edit',
                })}
              </Button>
            )}
            {toHandOver && canMove && (
              <Button onClick={openDialog(() => setHandingOver(true))}>
                {intl.formatMessage({
                  id: 'loans.handOver.open',
                  defaultMessage: 'Hand over…',
                })}
              </Button>
            )}
          </>
        }
      />

      {toHandOver && !canMove && <WhomToAskRead {...NO_LEND} />}

      {toHandOver && record.undoneAt && (
        <Alert severity="info">
          {intl.formatMessage(
            {
              id: 'loans.undone',
              defaultMessage:
                'Hand-over undone {date} by {name}: “{reason}”. Each lot is back on its shelf.',
            },
            {
              date: formatDay(organizationDayOf(record.undoneAt)),
              name: record.undoneByName ?? NO_VALUE,
              reason: record.undoReason ?? '',
            },
          )}
        </Alert>
      )}

      <Fields
        record={record}
        onCorrect={
          canMove && record.handedOverAt && !record.undoneAt
            ? openDialog(() => setCorrecting(true))
            : undefined
        }
      />

      <Lines record={record} />

      <History record={record} />

      {editing && (
        <LendDialog
          record={record}
          onClose={() => setEditing(false)}
          onSaved={reload}
        />
      )}
      {handingOver && (
        <HandOverDialog
          record={record}
          onClose={() => setHandingOver(false)}
          onHandedOver={async () => {
            setHandingOver(false);
            await reloadAtTitle();
          }}
        />
      )}
      {cancelling && (
        <CancelLentRecordDialog
          record={record}
          onClose={() => setCancelling(false)}
          onCancelled={reloadAtTitle}
        />
      )}
      {correcting && (
        <ReceivedByDialog
          record={record}
          onClose={() => setCorrecting(false)}
          onSaved={reload}
        />
      )}
    </Stack>
  );
}

/** Who holds it, a link to the partner's page; why; who raised it when. */
function Subtitle({ record }: { record: LentRecordDetail }) {
  const intl = useIntl();
  const can = useCan();
  return (
    <>
      {record.partnerId && can('partners.view') ? (
        <Link component={RouterLink} to={`/partners/${record.partnerId}`}>
          {record.partnerName}
        </Link>
      ) : (
        holderName(record, intl)
      )}
      {SEPARATOR}
      {lentPurposeWord(record.purpose)}
      {SEPARATOR}
      {intl.formatMessage(
        {
          id: 'supplierReturns.raisedOnBy',
          defaultMessage: 'raised {date} by {name}',
        },
        {
          date: formatDay(organizationDayOf(record.createdAt)),
          name: record.raisedByName,
        },
      )}
    </>
  );
}

/**
 * Held by, Why, Expected back with how often it moved and how late,
 * Contact, Their reference; once handed over, when and by whom, and
 * Received by with Change (E4); the note.
 */
function Fields({
  record,
  onCorrect,
}: {
  record: LentRecordDetail;
  onCorrect?: (event: { currentTarget: HTMLElement }) => void;
}) {
  const intl = useIntl();
  const handedOver = record.handedOverAt && !record.undoneAt;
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
        label={intl.formatMessage({
          id: 'loans.heldBy',
          defaultMessage: 'Held by',
        })}
        value={holderName(record, intl)}
      />
      <LabelledValue
        label={intl.formatMessage({ id: 'loans.why', defaultMessage: 'Why' })}
        value={lentPurposeWord(record.purpose)}
      />
      <LabelledValue
        label={intl.formatMessage({
          id: 'loans.expectedBack',
          defaultMessage: 'Expected back',
        })}
        value={
          <>
            {formatDay(record.expectedBack)}
            <LateChip days={record.daysLate} />
            <Moved times={record.dayMoves.length} />
          </>
        }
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
      {handedOver && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'loans.handedOver',
            defaultMessage: 'Handed over',
          })}
          value={intl.formatMessage(
            { id: 'loans.onBy', defaultMessage: '{date} by {name}' },
            {
              date: formatDay(organizationDayOf(record.handedOverAt!)),
              name: record.handedOverByName ?? NO_VALUE,
            },
          )}
        />
      )}
      {handedOver && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'loans.receivedBy',
            defaultMessage: 'Received by',
          })}
          value={
            <>
              {record.receivedBy ?? NO_VALUE}
              {onCorrect && (
                <Button
                  size="small"
                  variant="text"
                  sx={{ ml: 1 }}
                  onClick={onCorrect}
                >
                  {intl.formatMessage({
                    id: 'loans.receivedBy.change',
                    defaultMessage: 'Change',
                  })}
                </Button>
              )}
            </>
          }
        />
      )}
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
 * Its lines (v1's record board): to hand over, each item, how many, and
 * what is free now, more than that one amber word (R2); once handed over,
 * each lot with its expiry, Lent, Back, Closed and Still with them, a lot
 * that expires before the day back saying so (S6a), the server's figures.
 */
function Lines({ record }: { record: LentRecordDetail }) {
  const intl = useIntl();
  const toHandOver = record.status === 'to_hand_over';
  const cancelled = record.status === 'cancelled';

  return (
    <Paper variant="outlined">
      <TableContainer>
        <Table
          size="small"
          aria-label={intl.formatMessage({
            id: 'loans.lines',
            defaultMessage: 'What is lent',
          })}
        >
          <TableHead>
            <TableRow>
              <TableCell>
                {intl.formatMessage({
                  id: 'inventory.item',
                  defaultMessage: 'Item',
                })}
              </TableCell>
              {toHandOver || cancelled ? (
                <>
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'inventory.quantity',
                      defaultMessage: 'Quantity',
                    })}
                  </TableCell>
                  {toHandOver && (
                    <TableCell align="right">
                      {intl.formatMessage({
                        id: 'loans.freeNow',
                        defaultMessage: 'Free now',
                      })}
                    </TableCell>
                  )}
                </>
              ) : (
                <>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'inventory.lot',
                      defaultMessage: 'Lot',
                    })}
                  </TableCell>
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'loans.col.lent',
                      defaultMessage: 'Lent',
                    })}
                  </TableCell>
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'loans.col.back',
                      defaultMessage: 'Back',
                    })}
                  </TableCell>
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'loans.col.closed',
                      defaultMessage: 'Closed',
                    })}
                  </TableCell>
                  <TableCell align="right">
                    {intl.formatMessage({
                      id: 'loans.stillWithThem',
                      defaultMessage: 'Still with them',
                    })}
                  </TableCell>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {record.lines.map((line) =>
              toHandOver || cancelled || !line.lots.length ? (
                <TableRow key={line.id}>
                  <TableCell>
                    <ItemCell line={line} />
                  </TableCell>
                  <TableCell align="right">
                    {displayQuantity(line.quantity)}
                  </TableCell>
                  {toHandOver && (
                    <TableCell align="right">
                      <FreeNow line={line} />
                    </TableCell>
                  )}
                </TableRow>
              ) : (
                line.lots.map((lot, index) => (
                  <TableRow key={`${line.id} ${lot.lotId ?? ''}`}>
                    <TableCell>
                      {index === 0 && <ItemCell line={line} />}
                    </TableCell>
                    <TableCell>
                      {lot.lotId && lot.lotCode ? (
                        <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                          <LotLink id={lot.lotId} code={lot.lotCode} />
                          <ExpiryChip
                            expiresAt={lot.expiresAt}
                            expiry={lot.expiresAt ? 'date' : null}
                          />
                          {lot.expiresBeforeDue && (
                            <StatusChip
                              tone="warning"
                              label={intl.formatMessage({
                                id: 'loans.expiresBeforeDue',
                                defaultMessage: 'Expires before it is due back',
                              })}
                            />
                          )}
                        </Stack>
                      ) : (
                        intl.formatMessage({
                          id: 'loans.noLots',
                          defaultMessage: 'No lots',
                        })
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.quantity)}
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.back)}
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.closed)}
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.stillWithThem)}
                    </TableCell>
                  </TableRow>
                ))
              ),
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

function ItemCell({ line }: { line: LentRecordLine }) {
  return (
    <>
      {line.description} <Reference>{line.sku}</Reference>
    </>
  );
}

/** What is free now, and "more than is free" beside it where it is (R2). */
function FreeNow({ line }: { line: LentRecordLine }) {
  const intl = useIntl();
  if (line.freeNow === null) return NO_VALUE;
  const over = isMore(line.quantity, line.freeNow);
  return (
    <>
      {displayQuantity(line.freeNow)}
      {over && (
        <Typography
          component="span"
          variant="body2"
          sx={{ display: 'block', color: 'warning.dark' }}
        >
          {intl.formatMessage({
            id: 'loans.moreThanFree',
            defaultMessage: 'More than is free now',
          })}
        </Typography>
      )}
    </>
  );
}

/**
 * History (v1's record board): raised, handed over, undone, each day
 * moved with why, each take-back and close, cancelled; the newest first,
 * each with its day and whoever did it.
 */
function History({ record }: { record: LentRecordDetail }) {
  const intl = useIntl();
  const entries: { at: Date | string; text: ReactNode; key: string }[] = [
    {
      key: 'raised',
      at: record.createdAt,
      text: intl.formatMessage(
        { id: 'loans.history.raised', defaultMessage: 'Raised · {name}' },
        { name: record.raisedByName },
      ),
    },
  ];
  if (record.handedOverAt) {
    entries.push({
      key: 'handed',
      at: record.handedOverAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.handedOver',
          defaultMessage:
            '{received, select, none {Handed over} other {Handed over, received by {received}}} · {name}',
        },
        {
          received: record.receivedBy ?? 'none',
          name: record.handedOverByName ?? NO_VALUE,
        },
      ),
    });
  }
  if (record.undoneAt) {
    entries.push({
      key: 'undone',
      at: record.undoneAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.undone',
          defaultMessage: 'Hand-over undone: “{reason}” · {name}',
        },
        {
          reason: record.undoReason ?? '',
          name: record.undoneByName ?? NO_VALUE,
        },
      ),
    });
  }
  record.dayMoves.forEach((move, index) =>
    entries.push({
      key: `move-${index}`,
      at: move.movedAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.moved',
          defaultMessage:
            'Expected back moved from {from} to {to}: “{reason}” · {name}',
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
  record.takeBacks.forEach((takeBack) =>
    entries.push({
      key: `back-${takeBack.id}`,
      at: takeBack.takenAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.tookBack',
          defaultMessage: 'Took back {what} · {name}',
        },
        {
          what: intl.formatList(
            takeBack.piles.map((pile) =>
              intl.formatMessage(
                {
                  id: 'loans.history.pile',
                  defaultMessage:
                    '{quantity} of {what}, {condition, select, damaged {damaged} other {good}}',
                },
                {
                  quantity: displayQuantity(pile.quantity),
                  what: pile.lotCode ?? pile.sku,
                  condition: pile.condition,
                },
              ),
            ),
          ),
          name: takeBack.takenByName,
        },
      ),
    }),
  );
  record.closes.forEach((close) =>
    entries.push({
      key: `close-${close.id}`,
      at: close.closedAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.closed',
          defaultMessage: 'Closed {what} · {name}',
        },
        {
          what: intl.formatList(
            close.piles.map((pile) =>
              intl.formatMessage(
                {
                  id: 'loans.history.closedPile',
                  defaultMessage:
                    '{quantity} of {what}, {outcome, select, handed_out {handed out} other {lost or damaged}}',
                },
                {
                  quantity: displayQuantity(pile.quantity),
                  what: pile.lotCode ?? pile.sku,
                  outcome: pile.outcome,
                },
              ),
            ),
          ),
          name: close.closedByName,
        },
      ),
    }),
  );
  if (record.cancelledAt) {
    entries.push({
      key: 'cancelled',
      at: record.cancelledAt,
      text: intl.formatMessage({
        id: 'loans.history.cancelled',
        defaultMessage: 'Cancelled',
      }),
    });
  }
  entries.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <Stack spacing={1} component="section" aria-labelledby="lent-history">
      <Typography id="lent-history" variant="h6" component="h2">
        {intl.formatMessage({ id: 'loans.history', defaultMessage: 'History' })}
      </Typography>
      <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
        {entries.map((entry) => (
          <Typography component="li" variant="body2" key={entry.key}>
            {formatDay(organizationDayOf(entry.at))}
            {SEPARATOR}
            {entry.text}
          </Typography>
        ))}
      </Stack>
    </Stack>
  );
}
