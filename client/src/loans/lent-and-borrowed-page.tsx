import { Box, Tab, Tabs } from '@mui/material';
import { defineMessages, useIntl } from 'react-intl';

import { NAV_LABELS } from '../layout/navigation';
import { useAddressWrite } from '../lib/use-list-filters';
import { useTab } from '../lib/use-tab';
import { BorrowedTab } from './borrowed-tab';
import { LentTab } from './lent-tab';

/** Lent and borrowed's two tabs (ADR-099, R8; D6): ours with them, theirs with us. */
const LOANS_TABS = ['lent', 'borrowed'] as const;
type LoansTab = (typeof LOANS_TABS)[number];

const TAB_LABEL = defineMessages<LoansTab>({
  lent: { id: 'loans.tab.lent', defaultMessage: 'Lent' },
  borrowed: { id: 'loans.tab.borrowed', defaultMessage: 'Borrowed' },
});

/**
 * Lent and borrowed, the side menu's page for both (ADR-099, R8): Lent,
 * the organization's goods with another party, and Borrowed, another
 * party's goods here, the open one in the address as `?tab=` (useTab).
 * Both are read with `stock.view`, which the menu asks for.
 *
 * Each tab draws the page's header with its own export, then the tabs,
 * then its list, as Returns' do; only the open one is drawn, so the tabs
 * name no panel. Choosing a tab leaves the other's filters behind, since
 * the two filter by different statuses.
 */
export function LentAndBorrowedPage() {
  const intl = useIntl();
  const [tab] = useTab<LoansTab>(LOANS_TABS);
  const write = useAddressWrite();
  const choose = (next: LoansTab) =>
    write({
      tab: next === 'lent' ? null : next,
      status: null,
      from: null,
      to: null,
      partnerId: null,
      search: null,
    });

  // The two share the row, each label wrapping on a narrow phone rather
  // than scrolling out of sight (the cut-text walk).
  const tabRow = (
    <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Tabs
        value={tab}
        onChange={(_, next: LoansTab) => choose(next)}
        aria-label={intl.formatMessage(NAV_LABELS.lentAndBorrowed)}
      >
        {LOANS_TABS.map((id) => (
          <Tab
            key={id}
            value={id}
            label={intl.formatMessage(TAB_LABEL[id])}
            sx={{ flexShrink: 1, minWidth: 0 }}
          />
        ))}
      </Tabs>
    </Box>
  );

  return tab === 'lent' ? (
    <LentTab tabs={tabRow} />
  ) : (
    <BorrowedTab tabs={tabRow} />
  );
}
