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
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  BorrowedRecordDetail,
  BorrowedRecordEnvelope,
  BorrowedRecordLine,
} from '../api/types.gen';
import { HistoryButton } from '../audit/history-button';
import { useCan } from '../auth/permissions';
import { LabelledValue } from '../components/labelled-value';
import { type MoreAction, MoreMenu } from '../components/more-menu';
import { PageHeader } from '../components/page-header';
import { Reference } from '../components/reference';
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
import { LateChip } from './late';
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
 * without either is told whom to ask (#851).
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
    await reload();
    setLanded((count) => count + 1);
  }

  const more: MoreAction[] =
    borrowed && canAdjust
      ? [
          {
            label: intl.formatMessage({
              id: 'loans.lostOrDamaged.open',
              defaultMessage: 'Lost or damaged here…',
            }),
            onSelect: () => setSettling('lostOrDamaged'),
          },
        ]
      : [];

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[{ label: listLabel, to: list }]}
        title={record.number}
        headingRef={title}
        status={{
          label: borrowedStatusWord(record.status),
          color: COLOR_OF_TONE[STATUS_TONES.borrowedRecord[record.status]],
        }}
        beside={<LateChip days={record.daysLate} />}
        subtitle={<Subtitle record={record} />}
        actions={
          <>
            <HistoryButton resourceId={record.id} />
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
    </Stack>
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

  return (
    <Stack spacing={1}>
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
 * with what happened and the day the owner was told; the newest first,
 * each with its day and whoever did it.
 */
function History({ record }: { record: BorrowedRecordDetail }) {
  const intl = useIntl();
  const said = new Map(record.lines.map((line) => [line.id, line]));
  const entries = [
    {
      key: 'recorded',
      at: record.createdAt,
      text: intl.formatMessage(
        { id: 'loans.history.recorded', defaultMessage: 'Recorded · {name}' },
        { name: record.recordedByName },
      ),
    },
    ...record.settlements.map((settlement) => {
      const what = intl.formatList(
        settlement.lines.map((part) => {
          const line = said.get(part.lineId);
          return intl.formatMessage(
            { id: 'loans.undo.pile', defaultMessage: '{quantity} of {what}' },
            {
              quantity: displayQuantity(part.quantity),
              what: line?.sku ?? line?.description ?? NO_VALUE,
            },
          );
        }),
      );
      return {
        key: settlement.id,
        at: settlement.recordedAt,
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
      };
    }),
  ];
  entries.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <Stack spacing={1} component="section" aria-labelledby="borrowed-history">
      <Typography id="borrowed-history" variant="h6" component="h2">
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
