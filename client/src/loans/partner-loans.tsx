import { Box, Link, Paper, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { BorrowedRecordPage, LentRecordPage } from '../api/types.gen';
import { ListError } from '../components/list-error';
import { NAV_LABELS } from '../layout/navigation';
import { withQuery } from '../lib/api';
import { SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { useResource } from '../lib/use-resource';
import { useRowReturn } from '../lib/use-row-return';
import { BorrowedCard } from './borrowed-tab';
import { LentCard } from './lent-tab';

/** A group lists this many; its heading counts them all. */
const SHOWN = 5;

/**
 * A partner's page, Lent and borrowed (ADR-099, R14; S22a, the v7 board):
 * what this partner holds of ours and what of theirs is here, with no
 * further click. Two groups, each shown only with a record: Lent to them,
 * the records Lent with this partner, and Borrowed from them, the records
 * Borrowed from it; neither, no section.
 *
 * Each group is its tab's own read, filtered to this partner and that
 * status, five at most, in the list's order, the longest late first; its
 * heading's figure is that read's count, so See all, which opens the tab
 * so filtered, shows as many rows. Each row is the list's own card. Shown
 * with stock.view alone, which the page asks.
 */
export function PartnerLoans({ partnerId }: { partnerId: string }) {
  const intl = useIntl();
  const lent = useResource<LentRecordPage>(
    withQuery('/lent-records', {
      partnerId,
      status: 'lent',
      limit: String(SHOWN),
      // The section shows no value lent, so its statement is not asked.
      withoutValue: 'true',
    }),
  );
  const borrowed = useResource<BorrowedRecordPage>(
    withQuery('/borrowed-records', {
      partnerId,
      status: 'borrowed',
      limit: String(SHOWN),
    }),
  );
  // Back from a record puts focus on its row here (#473).
  const { rowReturn } = useRowReturn();

  const lentFailed = !!lent.error && !lent.data;
  const borrowedFailed = !!borrowed.error && !borrowed.data;
  const lentCount = lent.data?.counts?.lent ?? 0;
  const borrowedCount = borrowed.data?.counts?.borrowed ?? 0;
  if (!lentCount && !borrowedCount && !lentFailed && !borrowedFailed) {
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
        {lentFailed ? (
          <ListError error={lent.error} onRetry={() => void lent.reload()} />
        ) : (
          lent.data &&
          lentCount > 0 && (
            <Group
              heading={intl.formatMessage({
                id: 'loans.partner.lentTo',
                defaultMessage: 'Lent to them',
              })}
              count={lentCount}
              seeAll={{
                label: seeAll,
                to: withQuery('/lent-records', { partnerId, status: 'lent' }),
              }}
            >
              {lent.data.entries.map((row) => (
                <LentCard key={row.id} row={row} back={rowReturn(row.id)} />
              ))}
            </Group>
          )
        )}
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
 * One group: its heading with how many it holds in all, its first rows,
 * then See all, a link to the tab so filtered that offers Back here.
 */
function Group({
  heading,
  count,
  seeAll,
  children,
}: {
  heading: string;
  count: number;
  seeAll: { label: string; to: string };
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
      <Paper variant="outlined">
        <Stack component="ul" sx={{ m: 0, p: 0 }}>
          {children}
        </Stack>
      </Paper>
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
