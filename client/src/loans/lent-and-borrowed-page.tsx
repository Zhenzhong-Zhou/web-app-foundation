import { Box, Tab, Tabs } from '@mui/material';
import { defineMessages, useIntl } from 'react-intl';

import type { LentRecordTabCounts } from '../api/types.gen';
import { NAV_LABELS } from '../layout/navigation';
import { useAddressWrite } from '../lib/use-list-filters';
import { useResource } from '../lib/use-resource';
import { useTab } from '../lib/use-tab';
import { BorrowedTab } from './borrowed-tab';
import { LentTab } from './lent-tab';

/**
 * Lent and borrowed's three tabs (ADR-099, R8; D6; amended, R9): ours
 * with them, theirs with us, and ours at a store until it reports them
 * sold, the third as the board draws it.
 */
const LOANS_TABS = ['lent', 'borrowed', 'consignment'] as const;
type LoansTab = (typeof LOANS_TABS)[number];

const TAB_LABEL = defineMessages<LoansTab>({
  lent: { id: 'loans.tab.lent', defaultMessage: 'Lent' },
  borrowed: { id: 'loans.tab.borrowed', defaultMessage: 'Borrowed' },
  consignment: {
    id: 'loans.tab.consignment',
    defaultMessage: 'On consignment',
  },
});

/**
 * Lent and borrowed, the side menu's page for all three (ADR-099, R8): Lent,
 * the organization's goods with another party, Borrowed, another party's
 * goods here, and On consignment, the organization's goods at a store,
 * the open one in the address as `?tab=` (useTab). All are read with
 * `stock.view`, which the menu asks for.
 *
 * Each tab draws the page's header with its own export, then the tabs,
 * then its list, as Returns' do; only the open one is drawn, so the tabs
 * name no panel. Choosing a tab leaves the other's filters and sort
 * behind, since each filters by its own statuses.
 *
 * Each tab says how many open records it holds (#873's 17; CS11a), in
 * one read made each time the page opens, so a save on a record's page
 * shows in it on the way back with no reload.
 */
export function LentAndBorrowedPage() {
  const intl = useIntl();
  const [tab] = useTab<LoansTab>(LOANS_TABS);
  const write = useAddressWrite();
  const { data: counts } = useResource<LentRecordTabCounts>(
    '/lent-records/tab-counts',
  );
  const choose = (next: LoansTab) =>
    write({
      tab: next === 'lent' ? null : next,
      status: null,
      from: null,
      to: null,
      partnerId: null,
      search: null,
      sort: null,
      order: null,
    });

  // The tabs share the row, each label wrapping on a narrow phone rather
  // than scrolling out of sight (the cut-text walk).
  const tabRow = (
    <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Tabs
        value={tab}
        onChange={(_, next: LoansTab) => choose(next)}
        aria-label={intl.formatMessage(NAV_LABELS.lentAndBorrowed)}
      >
        {LOANS_TABS.map((id) => {
          const name = intl.formatMessage(TAB_LABEL[id]);
          const count = counts?.[id];
          return (
            <Tab
              key={id}
              value={id}
              label={
                count === undefined ? (
                  name
                ) : (
                  <TabLabel name={name} count={count} />
                )
              }
              // Read aloud, the number says what it counts (words.md's ⑧).
              aria-label={
                count === undefined
                  ? undefined
                  : intl.formatMessage(
                      {
                        id: 'loans.tab.counted',
                        defaultMessage:
                          '{tab}, {count, plural, one {# open} other {# open}}',
                      },
                      { tab: name, count },
                    )
              }
              sx={{ flexShrink: 1, minWidth: 0 }}
            />
          );
        })}
      </Tabs>
    </Box>
  );

  return tab === 'borrowed' ? (
    <BorrowedTab tabs={tabRow} />
  ) : (
    <LentTab key={tab} kind={tab === 'lent' ? 'loan' : tab} tabs={tabRow} />
  );
}

/** A tab's name and its count beside it, grey, as Items' tabs draw it. */
function TabLabel({ name, count }: { name: string; count: number }) {
  const intl = useIntl();
  return (
    <Box component="span">
      {intl.formatMessage(
        { id: 'loans.tab.label', defaultMessage: '{name} {count}' },
        {
          name,
          count: (
            <Box key="count" component="span" sx={{ color: 'text.secondary' }}>
              {intl.formatNumber(count)}
            </Box>
          ),
        },
      )}
    </Box>
  );
}
