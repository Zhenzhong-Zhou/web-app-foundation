import { Box, Link, Paper, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { BorrowedRecordPage, LentRecordPage } from '../api/types.gen';
import { ListError } from '../components/list-error';
import { NAV_LABELS } from '../layout/navigation';
import { withQuery } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import { SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { useResource } from '../lib/use-resource';
import { useRowReturn } from '../lib/use-row-return';
import { rem } from '../theme/rem';
import { BorrowedCard } from './borrowed-tab';
import { LentCard } from './lent-tab';

/** A group lists this many; its heading counts them all. */
const SHOWN = 5;

/**
 * A partner's page, Lent and borrowed (ADR-099, R14; S22a, the v7 board):
 * what this partner holds of ours and what of theirs is here, with no
 * further click. Three groups, each shown only with a record: Lent to
 * them, the loans Lent with this partner, then those raised for it and
 * still To hand over, each with its chip (review 22); Consigned to them,
 * its consignment records the same way, beside it (ADR-099, amended,
 * R11); and Borrowed from them, the records Borrowed from it; none, no
 * section. A card is at most 480 px wide, so a label stays near its value
 * on a wide screen (K19).
 *
 * Each group is its tab's own read, filtered to this partner and that
 * status, five at most, in the list's order, the longest late first; its
 * heading's figure is that read's count, so See all, which opens the tab
 * so filtered, shows as many rows; with records To hand over, read only
 * where the count says there are, the heading counts them too and See
 * all opens the partner's records whatever their status. Each row is the
 * list's own card. Shown with stock.view alone, which the page asks.
 */
export function PartnerLoans({ partnerId }: { partnerId: string }) {
  const intl = useIntl();
  const loans = useLentGroup(partnerId, 'loan');
  const consigned = useLentGroup(partnerId, 'consignment');
  const borrowed = useResource<BorrowedRecordPage>(
    withQuery('/borrowed-records', {
      partnerId,
      status: 'borrowed',
      limit: String(SHOWN),
    }),
  );
  // Back from a record puts focus on its row here (#473).
  const { rowReturn } = useRowReturn();

  const borrowedFailed = !!borrowed.error && !borrowed.data;
  const borrowedCount = borrowed.data?.counts?.borrowed ?? 0;
  if (
    !loans.count &&
    !consigned.count &&
    !borrowedCount &&
    !loans.failed &&
    !consigned.failed &&
    !borrowedFailed
  ) {
    return null;
  }

  const seeAll = intl.formatMessage({
    id: 'loans.partner.seeAll',
    defaultMessage: 'See all in Lent and borrowed',
  });

  return (
    <Box component="section" aria-labelledby="partner-loans">
      <Typography id="partner-loans" variant="h6" component="h2" sx={{ mb: 1 }}>
        {intl.formatMessage(NAV_LABELS.lentAndBorrowed)}
      </Typography>
      <Stack spacing={3}>
        <LentGroup
          group={loans}
          heading={intl.formatMessage({
            id: 'loans.partner.lentTo',
            defaultMessage: 'Lent to them',
          })}
          seeAll={seeAll}
          rowReturn={rowReturn}
        />
        <LentGroup
          group={consigned}
          heading={intl.formatMessage({
            id: 'loans.partner.consignedTo',
            defaultMessage: 'Consigned to them',
          })}
          seeAll={seeAll}
          rowReturn={rowReturn}
        />
        {borrowedFailed ? (
          <ListError
            error={borrowed.error}
            onRetry={() => void borrowed.reload()}
          />
        ) : (
          borrowed.data &&
          borrowedCount > 0 && (
            <Group
              heading={intl.formatMessage({
                id: 'loans.partner.borrowedFrom',
                defaultMessage: 'Borrowed from them',
              })}
              count={borrowedCount}
              seeAll={{
                label: seeAll,
                to: withQuery('/lent-records', {
                  tab: 'borrowed',
                  partnerId,
                  status: 'borrowed',
                }),
              }}
            >
              {borrowed.data.entries.map((row) => (
                <BorrowedCard key={row.id} row={row} back={rowReturn(row.id)} />
              ))}
            </Group>
          )
        )}
      </Stack>
    </Box>
  );
}

/**
 * One kind's records with this partner: those Lent (On consignment for
 * that kind), then those still To hand over, read only where the count
 * says there are; the tab's own reads, by its kind (ADR-099, amended).
 */
function useLentGroup(partnerId: string, kind: LentRecordKind) {
  // The Lent tab's read names no kind: loans are its default (CS2a).
  const ofKind = kind === 'consignment' ? { kind } : {};
  const lent = useResource<LentRecordPage>(
    withQuery('/lent-records', {
      partnerId,
      ...ofKind,
      status: 'lent',
      limit: String(SHOWN),
      // The section shows no value lent, so its statement is not asked.
      withoutValue: 'true',
    }),
  );
  // Raised for this partner and not yet handed over, after those lent.
  const waitingCount = lent.data?.counts?.toHandOver ?? 0;
  const waiting = useResource<LentRecordPage>(
    waitingCount > 0
      ? withQuery('/lent-records', {
          partnerId,
          ...ofKind,
          status: 'to_hand_over',
          limit: String(SHOWN),
          withoutValue: 'true',
        })
      : null,
  );
  return {
    partnerId,
    kind,
    lent,
    waiting,
    waitingCount,
    failed: !!lent.error && !lent.data,
    // Those To hand over are counted in the heading, so a failed read of
    // them is said, as any list's is (2nd 8).
    waitingFailed: waitingCount > 0 && !!waiting.error && !waiting.data,
    count: (lent.data?.counts?.lent ?? 0) + waitingCount,
    rows: [
      ...(lent.data?.entries ?? []),
      ...(waitingCount > 0 ? (waiting.data?.entries ?? []) : []),
    ].slice(0, SHOWN),
  };
}

/**
 * A kind's group, or its failed read with Try again; nothing while it
 * holds no record. See all opens the kind's tab so filtered.
 */
function LentGroup({
  group,
  heading,
  seeAll,
  rowReturn,
}: {
  group: ReturnType<typeof useLentGroup>;
  heading: string;
  seeAll: string;
  rowReturn: ReturnType<typeof useRowReturn>['rowReturn'];
}) {
  const { partnerId, kind, lent, waiting, waitingCount } = group;
  if (group.failed) {
    return <ListError error={lent.error} onRetry={() => void lent.reload()} />;
  }
  if (!lent.data || group.count === 0) return null;
  const tab = kind === 'consignment' ? { tab: kind } : {};
  return (
    <Group
      heading={heading}
      count={group.count}
      after={
        group.waitingFailed && (
          <ListError
            error={waiting.error}
            onRetry={() => void waiting.reload()}
          />
        )
      }
      seeAll={{
        label: seeAll,
        to: withQuery(
          '/lent-records',
          waitingCount > 0
            ? { ...tab, partnerId }
            : { ...tab, partnerId, status: 'lent' },
        ),
      }}
    >
      {group.rows.map((row) => (
        <LentCard key={row.id} row={row} back={rowReturn(row.id)} />
      ))}
    </Group>
  );
}

/**
 * One group: its heading with how many it holds in all, its first rows,
 * then See all, a link to the tab so filtered that offers Back here.
 */
function Group({
  heading,
  count,
  seeAll,
  after,
  children,
}: {
  heading: string;
  count: number;
  seeAll: { label: string; to: string };
  /** Said under the records, before See all: a read that failed. */
  after?: ReactNode;
  children: ReactNode;
}) {
  const intl = useIntl();
  return (
    <Stack spacing={1}>
      {/* The heading's words strong, then " · 7" muted, as the board
          draws it; the separator as the heading's own text, so its name
          reads "Lent to them · 7" however a reader joins the parts. */}
      <Typography
        variant="body1"
        component="h3"
        sx={{ color: 'text.secondary' }}
      >
        <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>
          {heading}
        </Box>
        {SEPARATOR}
        {intl.formatNumber(count)}
      </Typography>
      <Paper variant="outlined" sx={{ maxWidth: rem(480) }}>
        <Stack component="ul" sx={{ m: 0, p: 0 }}>
          {children}
        </Stack>
      </Paper>
      {after}
      <Link
        component={RouterLink}
        to={seeAll.to}
        state={OFFER_BACK}
        sx={{ alignSelf: 'flex-start' }}
      >
        {seeAll.label}
      </Link>
    </Stack>
  );
}
