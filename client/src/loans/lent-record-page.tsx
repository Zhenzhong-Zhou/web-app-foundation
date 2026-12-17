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
import { useRef, useState } from 'react';
import {
  defineMessage,
  defineMessages,
  type IntlShape,
  useIntl,
} from 'react-intl';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  LentRecordClose,
  LentRecordDetail,
  LentRecordEnvelope,
  LentRecordLine,
  LentRecordSale,
  LentRecordTakeBack,
} from '../api/types.gen';
import { HistoryButton } from '../audit/history-button';
import { useCan } from '../auth/permissions';
import { CardLine } from '../components/card-line';
import { ExpiryChip } from '../components/expiry-chip';
import { LabelledValue } from '../components/labelled-value';
import { LotLink } from '../components/lot-link';
import { type MoreAction, MoreMenu } from '../components/more-menu';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import { TableOrCards } from '../components/table-or-cards';
import { LoadFailure } from '../errors/load-failure';
import { AllMovementsOf } from '../inventory/all-movements-of';
import { invoiceStatus } from '../invoices/invoice-status';
import { NAV_LABELS } from '../layout/navigation';
import type { LentRecordKind } from '../lib/api-names';
import { isZero } from '../lib/decimal';
import { displayQuantity, formatDay, NO_VALUE, SEPARATOR } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useRecordOpened } from '../lib/recent';
import { organizationDayOf } from '../lib/time-zone';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusWhen } from '../lib/use-focus-when';
import { useResource } from '../lib/use-resource';
import { displayWithUnit } from '../products/units';
import { isMore } from '../supplier-returns/raise-body';
import { COLOR_OF_TONE, STATUS_TONES } from '../theme/status';
import { CloseDialog } from './close-dialog';
import { HandOverDialog } from './hand-over-dialog';
import { type HistoryEntry, HistoryLine } from './history-line';
import { LateChip, Moved } from './late';
import { lateStatus } from './late-status';
import { LendDialog } from './lend-dialog';
import {
  CancelLentRecordDialog,
  ReceivedByDialog,
  UndoDialog,
} from './lent-record-dialogs';
import { MoveDayDialog } from './move-day-dialog';
import { ReportSoldDialog } from './report-sold-dialog';
import { TakeBackDialog } from './take-back-dialog';
import { ValueLentAmount } from './value-lent';
import {
  holderName,
  lentPurposeWord,
  lentStatusWord,
  quantitiesOf,
  RECORD_WORDS,
} from './words';

/** The items' figures, heads in the table and labels on a phone's card. */
const LINE_WORDS = defineMessages({
  quantity: { id: 'inventory.quantity', defaultMessage: 'Quantity' },
  freeNow: { id: 'loans.freeNow', defaultMessage: 'Free now' },
  lent: { id: 'loans.col.lent', defaultMessage: 'Lent' },
  sent: { id: 'loans.col.sent', defaultMessage: 'Sent' },
  sold: { id: 'loans.col.sold', defaultMessage: 'Sold' },
  back: { id: 'loans.col.back', defaultMessage: 'Back' },
  closed: { id: 'loans.col.closed', defaultMessage: 'Closed' },
  still: { id: 'loans.stillWithThem', defaultMessage: 'Still with them' },
});

/**
 * Where Hand over…, Edit and Cancel would be, to a role without stock.move,
 * a consignment record's in its own word (the board's part ⑨).
 */
const NO_LEND = {
  loan: defineMessages({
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
  }),
  consignment: defineMessages({
    ask: {
      id: 'loans.noLend.ask.consignment',
      defaultMessage:
        'Your role does not include consigning goods or handing them over. To do more, ask {names}.',
    },
    none: {
      id: 'loans.noLend.none.consignment',
      defaultMessage:
        'Your role does not include consigning goods or handing them over.',
    },
  }),
};

/** The items table's name, by the record's kind (the board's part ⑨). */
const LINES_NAME = defineMessages<LentRecordKind>({
  loan: { id: 'loans.lines', defaultMessage: 'What is lent' },
  consignment: {
    id: 'loans.lines.consignment',
    defaultMessage: 'What is on consignment',
  },
});

/** Move the day…, by the record's kind (review 17; words ⑳). */
const MOVE_DAY_OPEN = defineMessages<LentRecordKind>({
  loan: { id: 'loans.moveDay.open', defaultMessage: 'Move the day…' },
  consignment: {
    id: 'loans.moveDay.report.open',
    defaultMessage: 'Move the report day…',
  },
});

/** History's day moved by hand, by the record's kind (review 17; words ㉘). */
const MOVED = defineMessages<LentRecordKind>({
  loan: {
    id: 'loans.history.moved',
    defaultMessage:
      'Expected back moved from {from} to {to}: “{reason}” · {name}',
  },
  consignment: {
    id: 'loans.history.movedReport',
    defaultMessage:
      'Next report due moved from {from} to {to}: “{reason}” · {name}',
  },
});

/** Where Take back… and Move the day… would be, to a role without stock.move. */
const NO_TAKE_BACK = defineMessages({
  ask: {
    id: 'loans.noTakeBack.ask',
    defaultMessage:
      'Your role does not include taking goods back or moving their day. To do more, ask {names}.',
  },
  none: {
    id: 'loans.noTakeBack.none',
    defaultMessage:
      'Your role does not include taking goods back or moving their day.',
  },
});

/** Report sold…: a consignment record's button, a loan's under More. */
const REPORT_SOLD_OPEN = defineMessage({
  id: 'loans.reportSold.open',
  defaultMessage: 'Report sold…',
});

/**
 * Where Report sold…, Take back… and Move the day… would be on a
 * consignment record, to a role without stock.move (ADR-099, amended, A2).
 */
const NO_TAKE_BACK_CONSIGNMENT = defineMessages({
  ask: {
    id: 'loans.noTakeBack.consignment.ask',
    defaultMessage:
      'Your role does not include reporting goods sold, taking goods back or moving their day. To do more, ask {names}.',
  },
  none: {
    id: 'loans.noTakeBack.consignment.none',
    defaultMessage:
      'Your role does not include reporting goods sold, taking goods back or moving their day.',
  },
});

/**
 * Where Report sold… would be, to a role that moves stock but may not
 * create and ship a sale, which Report sold makes (ADR-099, amended, A2).
 */
const NO_REPORT_SOLD = defineMessages({
  ask: {
    id: 'loans.noReportSold.ask',
    defaultMessage:
      'Your role does not include reporting goods sold, which makes a sale and ships it. To do that, ask {names}.',
  },
  none: {
    id: 'loans.noReportSold.none',
    defaultMessage:
      'Your role does not include reporting goods sold, which makes a sale and ships it.',
  },
});

/** Where Close what will not come back… would be, without stock.adjust. */
const NO_CLOSE = defineMessages({
  ask: {
    id: 'loans.noClose.ask',
    defaultMessage:
      'Your role does not include closing goods that will not come back. To do that, ask {names}.',
  },
  none: {
    id: 'loans.noClose.none',
    defaultMessage:
      'Your role does not include closing goods that will not come back.',
  },
});

/** A dialog the page opens over itself, one at a time. */
type Acting =
  | 'edit'
  | 'cancel'
  | 'handOver'
  | 'correct'
  | 'reportSold'
  | 'takeBack'
  | 'close'
  | 'moveDay'
  | 'undoHandOver'
  | 'undoTakeBack'
  | 'undoClose';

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
 * (#851). Lent, Take back… and, under More, Move the day…, Close what
 * will not come back…, and the undos, each asking why first: Undo
 * hand-over, greyed with its reason once anything is back or closed;
 * Undo the last take-back and Undo the last close, each naming what it
 * undoes, on a closed record too (R4, R5, R6; v1's record board).
 * Closing and its undo are stock.adjust's, the rest stock.move's. A
 * consignment record on consignment has Report sold… beside Take back…,
 * its main action, for whoever may also create and ship a sale (ADR-099,
 * amended, R4, A2); a role without one of them is told whom to ask. A
 * loan a partner holds has it under More, the same dialog without the
 * day, and its lines Sold once any is (CQ6a).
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
  const [acting, setActing] = useState<Acting | null>(null);

  // Just raised: focus on its title, where the page begins (ADR-099's
  // table, the third row).
  const title = useRef<HTMLHeadingElement>(null);
  const raised =
    typeof location.state === 'object' &&
    location.state !== null &&
    'raised' in location.state;
  useFocusWhen(title, raised && record !== null);
  const [landed, setLanded] = useState(0);
  useFocusWhen(title, landed);

  const listLabel = intl.formatMessage(NAV_LABELS.lentAndBorrowed);

  if (!record) {
    if (error) {
      return (
        <LoadFailure
          failure={failure}
          message={error}
          // A record of either kind, which nobody knows here (CS47a; Ⓗ).
          missingTitle={intl.formatMessage({
            id: 'status.missing.lentRecord',
            defaultMessage: 'This record doesn’t exist',
          })}
          list={{ to: '/lent-records', label: listLabel }}
          onRetry={() => void reload()}
        />
      );
    }
    return showSkeleton ? <Skeleton height={240} /> : null;
  }

  const toHandOver = record.status === 'to_hand_over';
  // The hand-over undone that brought it back, the last first (S41a).
  const lastUndone = record.undoneHandOvers[0];
  const lent = record.status === 'lent';
  const consignment = record.kind === 'consignment';
  // Its own tab of the list (ADR-099, amended, R9).
  const listPath = consignment
    ? '/lent-records?tab=consignment'
    : '/lent-records';
  const canMove = can('stock.move');
  const canAdjust = can('stock.adjust');
  // Report sold makes a sale and ships it (ADR-099, amended, A2): a
  // consignment record's, or a loan's a partner holds, under More (CQ6a).
  const reportable = consignment || record.partnerId !== null;
  const canReport =
    reportable && canMove && can('orders.create') && can('orders.ship');
  const partlyBack =
    record.status === 'lent' && record.lines.some((line) => !isZero(line.back));
  const anyClosed = record.lines.some((line) => !isZero(line.closed));
  const anySold = record.lines.some((line) => !isZero(line.sold));
  const lastTakeBack = record.takeBacks[0] ?? null;
  const lastClose = record.closes[0] ?? null;
  const holder = holderName(record, intl);

  /**
   * After an action that changes the record: read again, then focus at its
   * title, since the button pressed has gone with the old status; once its
   * dialog has left the page, so the dialog's own focus does not take it.
   */
  async function reloadAtTitle() {
    await reload();
    setLanded((count) => count + 1);
  }

  /** After a dialog's save: it closes, then the page lands at its title. */
  async function acted() {
    setActing(null);
    await reloadAtTitle();
  }

  const more: MoreAction[] = [
    ...(lent && canMove
      ? [
          {
            // A consignment record's day is its next report's (review
            // 17; words ⑳).
            label: intl.formatMessage(MOVE_DAY_OPEN[record.kind]),
            onSelect: () => setActing('moveDay'),
          },
        ]
      : []),
    ...(lent && canAdjust
      ? [
          {
            label: intl.formatMessage({
              id: 'loans.close.open',
              defaultMessage: 'Close what will not come back…',
            }),
            onSelect: () => setActing('close'),
          },
        ]
      : []),
    // A loan's partner bought some (CQ6a), as the board orders it.
    ...(lent && canReport && !consignment
      ? [
          {
            label: intl.formatMessage(REPORT_SOLD_OPEN),
            onSelect: () => setActing('reportSold'),
          },
        ]
      : []),
    ...(lastTakeBack && canMove
      ? [
          {
            label: intl.formatMessage(UNDO.takeBack),
            detail: undoneWhat(lastTakeBack, intl),
            onSelect: () => setActing('undoTakeBack'),
          },
        ]
      : []),
    ...(lastClose && canAdjust
      ? [
          {
            label: intl.formatMessage(UNDO.close),
            detail: undoneWhat(lastClose, intl),
            onSelect: () => setActing('undoClose'),
          },
        ]
      : []),
    ...(lent && canMove
      ? [
          {
            label: intl.formatMessage(UNDO.handOver),
            onSelect: () => setActing('undoHandOver'),
            // Greyed with its reason, as the board draws it (R3, F62);
            // a consignment record's once anything is sold too (R9).
            unavailable:
              partlyBack || anyClosed || anySold
                ? intl.formatMessage(
                    {
                      id: 'loans.undoHandOver.unavailable',
                      defaultMessage:
                        '{why, select, sold {Not once goods are sold} back {Not once goods are back} other {Not once goods are closed}}',
                    },
                    {
                      why: anySold ? 'sold' : partlyBack ? 'back' : 'closed',
                    },
                  )
                : undefined,
          },
        ]
      : []),
  ];

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[{ label: listLabel, to: listPath }]}
        title={record.number}
        headingRef={title}
        status={[
          {
            label: lentStatusWord(record.status, partlyBack, record.kind),
            color: COLOR_OF_TONE[STATUS_TONES.lentRecord[record.status]],
          },
          ...lateStatus(record.daysLate, intl),
        ]}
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
                onClick={openDialog(() => setActing('cancel'))}
              >
                {intl.formatMessage(RECORD_WORDS.cancel[record.kind])}
              </Button>
            )}
            {toHandOver && canMove && (
              <Button
                variant="outlined"
                onClick={openDialog(() => setActing('edit'))}
              >
                {intl.formatMessage({
                  id: 'common.edit',
                  defaultMessage: 'Edit',
                })}
              </Button>
            )}
            {toHandOver && canMove && (
              <Button onClick={openDialog(() => setActing('handOver'))}>
                {intl.formatMessage({
                  id: 'loans.handOver.open',
                  defaultMessage: 'Hand over…',
                })}
              </Button>
            )}
            <MoreMenu actions={more} />
            {lent && canMove && (
              <Button
                // A consignment record's main action is Report sold… (R4).
                variant={consignment && canReport ? 'outlined' : undefined}
                onClick={openDialog(() => setActing('takeBack'))}
              >
                {intl.formatMessage({
                  id: 'loans.takeBack.open',
                  defaultMessage: 'Take back…',
                })}
              </Button>
            )}
            {lent && consignment && canReport && (
              <Button onClick={openDialog(() => setActing('reportSold'))}>
                {intl.formatMessage(REPORT_SOLD_OPEN)}
              </Button>
            )}
          </>
        }
      />

      {toHandOver && !canMove && <WhomToAskRead {...NO_LEND[record.kind]} />}
      {lent && !canMove && (
        <WhomToAskRead
          {...(consignment ? NO_TAKE_BACK_CONSIGNMENT : NO_TAKE_BACK)}
        />
      )}
      {lent && consignment && canMove && !canReport && (
        <WhomToAskRead {...NO_REPORT_SOLD} />
      )}
      {lent && canMove && !canAdjust && <WhomToAskRead {...NO_CLOSE} />}

      {toHandOver && lastUndone && (
        <Alert severity="info">
          {intl.formatMessage(
            {
              id: 'loans.undone',
              defaultMessage:
                'Hand-over undone {date} by {name}: “{reason}”. Each lot is back on its shelf.',
            },
            {
              date: formatDay(organizationDayOf(lastUndone.undoneAt)),
              name: lastUndone.undoneByName,
              reason: lastUndone.undoReason,
            },
          )}
        </Alert>
      )}

      <Fields
        record={record}
        onCorrect={
          canMove && record.handedOverAt
            ? openDialog(() => setActing('correct'))
            : undefined
        }
      />

      <Lines record={record} />
      {/* Its moves on Movements, as an order's page has (review 14). */}
      <AllMovementsOf of={{ lentRecordId: record.id }} number={record.number} />

      <SalesReported record={record} />

      <History record={record} />

      {acting === 'edit' && (
        <LendDialog
          record={record}
          onClose={() => setActing(null)}
          onSaved={reload}
        />
      )}
      {acting === 'handOver' && (
        <HandOverDialog
          record={record}
          onClose={() => setActing(null)}
          onHandedOver={acted}
          // Where sales hold some, Edit the record beside Cancel (K31).
          onEdit={toHandOver && canMove ? () => setActing('edit') : undefined}
        />
      )}
      {acting === 'cancel' && (
        <CancelLentRecordDialog
          record={record}
          onClose={() => setActing(null)}
          onCancelled={reloadAtTitle}
        />
      )}
      {acting === 'correct' && (
        <ReceivedByDialog
          record={record}
          onClose={() => setActing(null)}
          onSaved={reload}
        />
      )}
      {acting === 'reportSold' && (
        <ReportSoldDialog
          record={record}
          onClose={() => setActing(null)}
          onReported={acted}
        />
      )}
      {acting === 'takeBack' && (
        <TakeBackDialog
          record={record}
          onClose={() => setActing(null)}
          onTakenBack={acted}
        />
      )}
      {acting === 'close' && (
        <CloseDialog
          record={record}
          onClose={() => setActing(null)}
          onClosed={acted}
        />
      )}
      {acting === 'moveDay' && (
        <MoveDayDialog
          record={record}
          onClose={() => setActing(null)}
          onMoved={acted}
        />
      )}
      {acting === 'undoHandOver' && (
        <UndoDialog
          title={intl.formatMessage(
            {
              id: 'loans.undoHandOver.title',
              defaultMessage: 'Undo hand-over · {number}',
            },
            { number: record.number },
          )}
          notice={intl.formatMessage(
            {
              id: 'loans.undoHandOver.notice',
              defaultMessage:
                'Each lot goes back on the shelf it left, and {number} is to hand over again.',
            },
            { number: <Reference>{record.number}</Reference> },
          )}
          label={intl.formatMessage(UNDO.handOver)}
          path={`/lent-records/${record.id}/undo-hand-over`}
          success={intl.formatMessage(
            {
              id: 'loans.undoHandOver.done',
              defaultMessage:
                'Hand-over undone. {number} is to hand over again.',
            },
            { number: record.number },
          )}
          onClose={() => setActing(null)}
          onUndone={acted}
        />
      )}
      {acting === 'undoTakeBack' && lastTakeBack && (
        <UndoDialog
          title={intl.formatMessage(
            {
              id: 'loans.undoTakeBack.title',
              defaultMessage: 'Undo the last take-back · {number}',
            },
            { number: record.number },
          )}
          notice={intl.formatMessage(
            {
              id: 'loans.undoTakeBack.notice',
              defaultMessage:
                '{what} go to {holder} again, and Still with them reads as before. Take back… then records it again.',
            },
            { what: undoneWhat(lastTakeBack, intl), holder },
          )}
          label={intl.formatMessage(UNDO.takeBack)}
          path={`/lent-records/${record.id}/undo-take-back`}
          body={{ takeBackId: lastTakeBack.id }}
          success={intl.formatMessage(
            {
              id: 'loans.undoTakeBack.done',
              defaultMessage:
                'Take-back undone. The goods are with {holder} again.',
            },
            { holder },
          )}
          onClose={() => setActing(null)}
          onUndone={acted}
        />
      )}
      {acting === 'undoClose' && lastClose && (
        <UndoDialog
          title={intl.formatMessage(
            {
              id: 'loans.undoClose.title',
              defaultMessage: 'Undo the last close · {number}',
            },
            { number: record.number },
          )}
          notice={intl.formatMessage(
            {
              id: 'loans.undoClose.notice',
              defaultMessage:
                '{what} are with {holder} again, and stock takes back the value that left.',
            },
            { what: undoneWhat(lastClose, intl), holder },
          )}
          label={intl.formatMessage(UNDO.close)}
          path={`/lent-records/${record.id}/undo-close`}
          body={{ closeId: lastClose.id }}
          success={intl.formatMessage(
            {
              id: 'loans.undoClose.done',
              defaultMessage:
                'Close undone. The goods are with {holder} again.',
            },
            { holder },
          )}
          onClose={() => setActing(null)}
          onUndone={acted}
        />
      )}
    </Stack>
  );
}

/** The three undos' names, in the menu and on their buttons (D6). */
const UNDO = defineMessages({
  handOver: {
    id: 'loans.undoHandOver.action',
    defaultMessage: 'Undo hand-over',
  },
  takeBack: {
    id: 'loans.undoTakeBack.action',
    defaultMessage: 'Undo the last take-back',
  },
  close: {
    id: 'loans.undoClose.action',
    defaultMessage: 'Undo the last close',
  },
});

/**
 * What a take-back or a close moved, as its undo names it: "Dec 8, 2026,
 * 3 of VC-0402 and 1 of STAND-01".
 */
function undoneWhat(
  done: LentRecordTakeBack | LentRecordClose,
  intl: IntlShape,
): string {
  const at = 'takenAt' in done ? done.takenAt : done.closedAt;
  return intl.formatMessage(
    { id: 'loans.undo.what', defaultMessage: '{date}, {what}' },
    {
      date: formatDay(organizationDayOf(at)),
      what: pilesWhat(done, intl),
    },
  );
}

/**
 * What a take-back or a close moved, lot by lot: "3 of VC-0402 and 1 of
 * STAND-01", as its undo and History's undo line name it.
 */
function pilesWhat(
  done: LentRecordTakeBack | LentRecordClose,
  intl: IntlShape,
): string {
  return quantitiesOf(
    done.piles.map((pile) => ({
      quantity: pile.quantity,
      what: pile.lotCode ?? pile.sku,
    })),
    intl,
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
      {record.purpose && (
        <>
          {SEPARATOR}
          {lentPurposeWord(record.purpose)}
        </>
      )}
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
 * Received by with Change (E4); while Lent, the value lent, at cost, for
 * whoever may see costs (R14, E9); the note.
 *
 * Its labelled values are a copy of the borrowed record page's, kept so (review
 * 52): each record names different parts. Extracted with the loans' other
 * copies, filed for branch 4.
 */
function Fields({
  record,
  onCorrect,
}: {
  record: LentRecordDetail;
  onCorrect?: (event: { currentTarget: HTMLElement }) => void;
}) {
  const intl = useIntl();
  const handedOver = record.handedOverAt;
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
      {/* A consignment record asks no why (ADR-099, amended). */}
      {record.purpose && (
        <LabelledValue
          label={intl.formatMessage({ id: 'loans.why', defaultMessage: 'Why' })}
          value={lentPurposeWord(record.purpose)}
        />
      )}
      <LabelledValue
        label={
          record.kind === 'consignment'
            ? intl.formatMessage({
                id: 'loans.nextReportDue',
                defaultMessage: 'Next report due',
              })
            : intl.formatMessage({
                id: 'loans.expectedBack',
                defaultMessage: 'Expected back',
              })
        }
        value={
          <>
            {formatDay(record.expectedBack)}
            <LateChip days={record.daysLate} />
            {/* Moved by hand: a move at a report is the store's next
                report, not the day slipping, as the list counts (CS8a). */}
            <Moved
              times={record.dayMoves.filter((move) => !move.sale).length}
            />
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
      {/* Only to a reader with costs.view, while Lent (R14, E9). */}
      {record.valueLent && (
        <LabelledValue
          label={
            record.kind === 'consignment'
              ? intl.formatMessage({
                  id: 'loans.valueOnConsignment',
                  defaultMessage: 'Value on consignment, at cost',
                })
              : intl.formatMessage({
                  id: 'loans.valueLent',
                  defaultMessage: 'Value lent, at cost',
                })
          }
          value={<ValueLentAmount value={record.valueLent} />}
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
  // A consignment record's lots read Sent and Sold (the board's ②); a
  // loan's Sold too once its partner bought some (CQ6a).
  const consignment = record.kind === 'consignment';
  const sells = consignment || record.lines.some((line) => !isZero(line.sold));

  const label = (id: keyof typeof LINE_WORDS) =>
    intl.formatMessage(LINE_WORDS[id]);
  // The table's name, and the cards' on a phone (2nd 18).
  const named = intl.formatMessage(LINES_NAME[record.kind]);
  // The lot asked for, under its item, while to hand over (S18a).
  const askedLot = (line: LentRecordDetail['lines'][number]) =>
    toHandOver &&
    line.askedLotCode && (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {intl.formatMessage(
          {
            id: 'loans.lend.askedLot',
            defaultMessage: 'Asked for: lot {lot}',
          },
          { lot: <Reference>{line.askedLotCode}</Reference> },
        )}
      </Typography>
    );
  const table = (
    <Paper variant="outlined">
      <TableContainer>
        <Table size="small" aria-label={named}>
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
                    {label(consignment ? 'sent' : 'lent')}
                  </TableCell>
                  {sells && (
                    <TableCell align="right">{label('sold')}</TableCell>
                  )}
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
                    {askedLot(line)}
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
                      <LotCell lot={lot} record={record} />
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.quantity)}
                    </TableCell>
                    {sells && (
                      <TableCell align="right">
                        {displayQuantity(lot.sold)}
                      </TableCell>
                    )}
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

  // On a phone, each line a card, its figures label by value, so Still
  // with them is never off the screen (review 35).
  const cards = (
    <Paper variant="outlined">
      <Stack component="ul" aria-label={named} sx={{ m: 0, p: 0 }}>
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
                <ItemCell line={line} />
              </Typography>
              {askedLot(line)}
              {toHandOver || cancelled || !line.lots.length ? (
                <>
                  <CardLine label={label('quantity')}>
                    {displayQuantity(line.quantity)}
                  </CardLine>
                  {toHandOver && (
                    <CardLine label={label('freeNow')}>
                      <FreeNow line={line} />
                    </CardLine>
                  )}
                </>
              ) : (
                line.lots.map((lot) => (
                  <Stack key={lot.lotId ?? ''} spacing={1}>
                    <LotCell lot={lot} record={record} />
                    <CardLine label={label(consignment ? 'sent' : 'lent')}>
                      {displayQuantity(lot.quantity)}
                    </CardLine>
                    {sells && (
                      <CardLine label={label('sold')}>
                        {displayQuantity(lot.sold)}
                      </CardLine>
                    )}
                    <CardLine label={label('back')}>
                      {displayQuantity(lot.back)}
                    </CardLine>
                    <CardLine label={label('closed')}>
                      {displayQuantity(lot.closed)}
                    </CardLine>
                    <CardLine label={label('still')}>
                      {displayQuantity(lot.stillWithThem)}
                    </CardLine>
                  </Stack>
                ))
              )}
            </Stack>
          </Box>
        ))}
      </Stack>
    </Paper>
  );

  return <TableOrCards loading={false} table={table} cards={cards} />;
}

/**
 * A lot of a line: its link, its expiry, and whether it outlasts the day;
 * a consignment record's, whether it has the days left the store needs,
 * in Ship's own words (CS3a). Either only while some of the lot is still
 * with the holder: one sold, back or closed whole needs no warning (#873's
 * 28).
 */
function LotCell({
  lot,
  record,
}: {
  lot: LentRecordLine['lots'][number];
  record: LentRecordDetail;
}) {
  const intl = useIntl();
  const minDays = record.kind === 'consignment' ? record.minDaysLeft : null;
  return lot.lotId && lot.lotCode ? (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      <LotLink id={lot.lotId} code={lot.lotCode} />
      <ExpiryChip
        expiresAt={lot.expiresAt}
        expiry={lot.expiresAt ? 'date' : null}
      />
      {/* As the server works it out: never an expired lot, whose own
          chip says so, and on a consignment record only by the store's
          minimum, none without one (CS3a; review 36). */}
      {lot.expiresBeforeDue && !isZero(lot.stillWithThem) && (
        <StatusChip
          tone="warning"
          label={
            record.kind === 'consignment'
              ? intl.formatMessage(
                  {
                    id: 'orders.ship.fewerDaysLeft',
                    defaultMessage:
                      'Fewer than {days, plural, one {# day} other {# days}} left',
                  },
                  { days: minDays ?? 0 },
                )
              : intl.formatMessage({
                  id: 'loans.expiresBeforeDue',
                  defaultMessage: 'Expires before it is due back',
                })
          }
        />
      )}
    </Stack>
  ) : (
    intl.formatMessage({
      id: 'loans.noLots',
      defaultMessage: 'No lots',
    })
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
 * History (v1's record board; S29a): raised, each hand-over, each day
 * moved with why, each take-back and close, cancelled with who; the newest
 * first, each with its day and whoever did it. Nothing leaves it: a step
 * undone stays where it was, greyed with "undone" after it, and its undo
 * is a line of its own with what, why and who, as a borrowed record's
 * page words one.
 */
function History({ record }: { record: LentRecordDetail }) {
  const intl = useIntl();
  const entries: HistoryEntry[] = [
    {
      key: 'raised',
      at: record.createdAt,
      text: intl.formatMessage(
        { id: 'loans.history.raised', defaultMessage: 'Raised · {name}' },
        { name: record.raisedByName },
      ),
    },
  ];
  const handedOver = (received: string | null, name: string | null) =>
    intl.formatMessage(
      {
        id: 'loans.history.handedOver',
        defaultMessage:
          '{received, select, none {Handed over} other {Handed over, received by {received}}} · {name}',
      },
      { received: received ?? 'none', name: name ?? NO_VALUE },
    );
  // The lots a consignment record handed over under its store's minimum
  // days left, kept with the hand-over (CS29a): named after who received
  // them, nothing typed.
  const under = record.lines.flatMap((line) =>
    line.lots.flatMap((lot) =>
      lot.underStoreMinimum && lot.lotCode ? [lot.lotCode] : [],
    ),
  );
  // The record's own hand-over while it stands; once undone, it is in
  // undoneHandOvers (S41a).
  if (record.handedOverAt) {
    entries.push({
      key: 'handed',
      at: record.handedOverAt,
      text:
        record.handOverMinDaysLeft !== null && under.length
          ? intl.formatMessage(
              {
                id: 'loans.history.handedOverUnder',
                defaultMessage:
                  '{received, select, none {Handed over} other {Handed over, received by {received}}} · {lots} under the store’s {days, plural, one {# day} other {# days}} · {name}',
              },
              {
                received: record.receivedBy ?? 'none',
                lots: intl.formatList(under),
                days: record.handOverMinDaysLeft,
                name: record.handedOverByName ?? NO_VALUE,
              },
            )
          : handedOver(record.receivedBy, record.handedOverByName),
    });
  }
  record.undoneHandOvers.forEach((handOver, index) => {
    entries.push(
      {
        key: `handed-${index}`,
        at: handOver.handedOverAt,
        text: handedOver(handOver.receivedBy, handOver.handedOverByName),
        undone: true,
      },
      {
        key: `handed-undone-${index}`,
        at: handOver.undoneAt,
        text: intl.formatMessage(
          {
            id: 'loans.history.undone',
            defaultMessage: 'Hand-over undone: “{reason}” · {name}',
          },
          { reason: handOver.undoReason, name: handOver.undoneByName },
        ),
      },
    );
  });
  record.dayMoves.forEach((move, index) =>
    entries.push({
      key: `move-${index}`,
      at: move.movedAt,
      // A move made at a report names its sale, a link, in place of why
      // (CS8a), worded here in the reader's language.
      text: move.sale
        ? intl.formatMessage(
            {
              id: 'loans.history.movedAtReport',
              defaultMessage:
                'Next report due moved from {from} to {to}, at report {sale} · {name}',
            },
            {
              from: formatDay(move.fromDay),
              to: formatDay(move.toDay),
              // A link only for a reader who may view orders (review 9).
              sale: <SaleLink sale={move.sale} />,
              name: move.movedByName,
            },
          )
        : intl.formatMessage(MOVED[record.kind], {
            from: formatDay(move.fromDay),
            to: formatDay(move.toDay),
            reason: move.reason,
            name: move.movedByName,
          }),
    }),
  );
  const tookBack = (takeBack: LentRecordTakeBack) =>
    intl.formatMessage(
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
    );
  record.takeBacks.forEach((takeBack) =>
    entries.push({
      key: `back-${takeBack.id}`,
      at: takeBack.takenAt,
      text: tookBack(takeBack),
    }),
  );
  record.undoneTakeBacks.forEach((takeBack) =>
    entries.push(
      {
        key: `back-${takeBack.id}`,
        at: takeBack.takenAt,
        text: tookBack(takeBack),
        undone: true,
      },
      {
        key: `back-undone-${takeBack.id}`,
        at: takeBack.undoneAt,
        text: intl.formatMessage(
          {
            id: 'loans.history.takeBackUndone',
            defaultMessage: 'Take-back undone, {what}: “{reason}” · {name}',
          },
          {
            what: pilesWhat(takeBack, intl),
            reason: takeBack.undoReason,
            name: takeBack.undoneByName,
          },
        ),
      },
    ),
  );
  const closed = (close: LentRecordClose) =>
    intl.formatMessage(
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
    );
  record.closes.forEach((close) =>
    entries.push({
      key: `close-${close.id}`,
      at: close.closedAt,
      text: closed(close),
    }),
  );
  record.undoneCloses.forEach((close) =>
    entries.push(
      {
        key: `close-${close.id}`,
        at: close.closedAt,
        text: closed(close),
        undone: true,
      },
      {
        key: `close-undone-${close.id}`,
        at: close.undoneAt,
        text: intl.formatMessage(
          {
            id: 'loans.history.closeUndone',
            defaultMessage: 'Close undone, {what}: “{reason}” · {name}',
          },
          {
            what: pilesWhat(close, intl),
            reason: close.undoReason,
            name: close.undoneByName,
          },
        ),
      },
    ),
  );
  // Each report of a consignment record, and its undo where its
  // shipment was voided, the sale a link (CS9a; words.md's ⑦).
  record.sales.forEach((sale) => {
    const link = <SaleLink sale={sale} />;
    entries.push({
      key: `sale-${sale.orderId}`,
      at: sale.reportedAt,
      text: intl.formatMessage(
        {
          id: 'loans.history.reportedSold',
          defaultMessage: 'Reported sold {quantity}, {sale} · {name}',
        },
        {
          quantity: saleQuantity(sale, intl),
          sale: link,
          name: sale.reportedByName,
        },
      ),
      undone: !!sale.voidedAt,
    });
    if (sale.voidedAt) {
      entries.push({
        key: `sale-undone-${sale.orderId}`,
        at: sale.voidedAt,
        text: intl.formatMessage(
          {
            id: 'loans.history.reportUndone',
            defaultMessage: 'Report sold undone, {sale}: “{reason}” · {name}',
          },
          {
            sale: link,
            reason: sale.voidReason ?? NO_VALUE,
            name: sale.voidedByName ?? NO_VALUE,
          },
        ),
      });
    }
  });
  if (record.cancelledAt) {
    entries.push({
      key: 'cancelled',
      at: record.cancelledAt,
      text: intl.formatMessage(
        { id: 'loans.history.cancelled', defaultMessage: 'Cancelled · {name}' },
        { name: record.cancelledByName ?? NO_VALUE },
      ),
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
          <HistoryLine key={entry.key} entry={entry} />
        ))}
      </Stack>
    </Stack>
  );
}

/** A reported sale's figures, each unit's own: "6 each and 2 kg". */
function saleQuantity(sale: LentRecordSale, intl: IntlShape): string {
  return intl.formatList(
    sale.quantities.map((each) =>
      displayWithUnit(each.quantity, each.unitOfMeasure, intl),
    ),
  );
}

/** A reported sale's number, a link to the sale for whoever may see orders. */
function SaleLink({
  sale,
}: {
  sale: Pick<LentRecordSale, 'orderId' | 'orderNumber'>;
}) {
  const can = useCan();
  const number = <Reference>{sale.orderNumber}</Reference>;
  return can('orders.view') ? (
    <Link component={RouterLink} to={`/orders/${sale.orderId}`}>
      {number}
    </Link>
  ) : (
    number
  );
}

/** A reported sale's invoice: its number and status, or still to make. */
function SaleInvoice({ sale }: { sale: LentRecordSale }) {
  const intl = useIntl();
  const can = useCan();
  const { invoice } = sale;
  if (!invoice) {
    return sale.voidedAt
      ? NO_VALUE
      : intl.formatMessage({
          id: 'loans.sales.noInvoice',
          defaultMessage: 'Still to make',
        });
  }
  const status = invoiceStatus(invoice.status);
  const name = invoice.number ? (
    <Reference>{invoice.number}</Reference>
  ) : (
    status.label
  );
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      {can('invoices.view') ? (
        <Link component={RouterLink} to={`/invoices/${invoice.id}`}>
          {name}
        </Link>
      ) : (
        <span>{name}</span>
      )}
      {invoice.number && (
        <StatusChip
          tone={STATUS_TONES.invoice[invoice.status]}
          label={status.label}
        />
      )}
    </Stack>
  );
}

/** The sales reported's words, heads in the table and labels on a card. */
const SALE_WORDS = defineMessages({
  sale: { id: 'loans.sales.sale', defaultMessage: 'Sale' },
  soldThrough: {
    id: 'loans.sales.soldThrough',
    defaultMessage: 'Sales up to',
  },
  quantity: { id: 'inventory.quantity', defaultMessage: 'Quantity' },
  invoice: { id: 'loans.sales.invoice', defaultMessage: 'Invoice' },
});

/**
 * A consignment record's Sales reported (ADR-099, amended, R9; board 2's
 * ②), and a loan's once its partner bought some (CQ6a): each report, the newest first, with its sale, the store's report
 * number, the day sold through, how many and its invoice. A report whose
 * shipment was voided stays, greyed and marked undone, as History marks
 * an undone take-back (S29a, CS9a). Nothing while none is reported.
 */
function SalesReported({ record }: { record: LentRecordDetail }) {
  const intl = useIntl();
  if (!record.sales.length) return null;
  const word = (id: keyof typeof SALE_WORDS | 'reportNumber') =>
    intl.formatMessage(
      id === 'reportNumber'
        ? RECORD_WORDS.reportNumber[record.kind]
        : SALE_WORDS[id],
    );
  const named = intl.formatMessage({
    id: 'loans.sales.title',
    defaultMessage: 'Sales reported',
  });
  const undone = (sale: LentRecordSale) =>
    sale.voidedAt && (
      <>
        {' '}
        {intl.formatMessage({
          id: 'loans.history.undoneMark',
          defaultMessage: '· undone',
        })}
      </>
    );
  const grey = (sale: LentRecordSale) =>
    sale.voidedAt ? { color: 'text.secondary' } : undefined;

  const table = (
    <Paper variant="outlined">
      <TableContainer>
        <Table size="small" aria-labelledby="lent-sales">
          <TableHead>
            <TableRow>
              <TableCell>{word('sale')}</TableCell>
              <TableCell>{word('reportNumber')}</TableCell>
              <TableCell>{word('soldThrough')}</TableCell>
              <TableCell align="right">{word('quantity')}</TableCell>
              <TableCell>{word('invoice')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {record.sales.map((sale) => (
              <TableRow key={sale.orderId}>
                <TableCell sx={grey(sale)}>
                  <SaleLink sale={sale} />
                  {undone(sale)}
                </TableCell>
                <TableCell sx={grey(sale)}>
                  {sale.reportNumber ? (
                    <Reference>{sale.reportNumber}</Reference>
                  ) : (
                    NO_VALUE
                  )}
                </TableCell>
                <TableCell sx={grey(sale)}>
                  {formatDay(sale.soldThrough)}
                </TableCell>
                <TableCell align="right" sx={grey(sale)}>
                  {saleQuantity(sale, intl)}
                </TableCell>
                <TableCell>
                  <SaleInvoice sale={sale} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );

  const cards = (
    <Paper variant="outlined">
      <Stack component="ul" aria-labelledby="lent-sales" sx={{ m: 0, p: 0 }}>
        {record.sales.map((sale) => (
          <Box
            component="li"
            key={sale.orderId}
            sx={{
              listStyle: 'none',
              p: 2,
              '& + &': { borderTop: 1, borderColor: 'divider' },
            }}
          >
            <Stack spacing={1}>
              <Typography sx={grey(sale)}>
                <SaleLink sale={sale} />
                {undone(sale)}
              </Typography>
              <CardLine label={word('reportNumber')}>
                {sale.reportNumber ?? NO_VALUE}
              </CardLine>
              <CardLine label={word('soldThrough')}>
                {formatDay(sale.soldThrough)}
              </CardLine>
              <CardLine label={word('quantity')}>
                {saleQuantity(sale, intl)}
              </CardLine>
              <CardLine label={word('invoice')}>
                <SaleInvoice sale={sale} />
              </CardLine>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Paper>
  );

  return (
    <Stack spacing={1} component="section" aria-labelledby="lent-sales">
      <Typography id="lent-sales" variant="h6" component="h2">
        {named}
      </Typography>
      <TableOrCards loading={false} table={table} cards={cards} />
    </Stack>
  );
}
