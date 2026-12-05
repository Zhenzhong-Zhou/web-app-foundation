import { Box, Tab, Tabs } from '@mui/material';
import { defineMessages, useIntl } from 'react-intl';

import { useCan } from '../auth/permissions';
import { useAddressWrite } from '../lib/use-list-filters';
import { useTab } from '../lib/use-tab';
import { SupplierReturnsTab } from '../supplier-returns/supplier-returns-tab';
import { CustomerReturnsTab } from './rmas-page';

/** Returns' two tabs (ADR-098, 6a): one word, its two meanings apart. */
const RETURNS_TABS = ['customers', 'suppliers'] as const;
type ReturnsTab = (typeof RETURNS_TABS)[number];

const TAB_LABEL = defineMessages<ReturnsTab>({
  customers: { id: 'returns.tab.customers', defaultMessage: 'From customers' },
  suppliers: { id: 'returns.tab.suppliers', defaultMessage: 'To suppliers' },
});

/** What each tab may be seen with (S4a): its own permission. */
const TAB_PERMISSION = {
  customers: 'return_authorizations.view',
  suppliers: 'orders.view',
} as const;

/**
 * Returns, the menu's one page for both (ADR-098, R8 and #671's point
 * 10): From customers, the return authorizations as they were listed,
 * and To suppliers, the returns to a supplier, the open one in the
 * address as `?tab=` (useTab).
 *
 * Each tab by its own permission (S4a): a tab the reader may not see is
 * not drawn, the page opens on the first they may, and an address naming
 * the other lands there too. Each tab draws the page's header with its
 * own actions, then the tabs, then its list, as Inventory's do; only the
 * open one is drawn, so the tabs name no panel. Choosing a tab leaves the
 * other's filters behind, since the two lists filter by different
 * statuses.
 */
export function ReturnsPage() {
  const intl = useIntl();
  const can = useCan();
  const seen = RETURNS_TABS.filter((tab) => can(TAB_PERMISSION[tab]));
  // Neither, from an address typed: From customers, which the server
  // refuses, saying so.
  const tabs = seen.length > 0 ? seen : (['customers'] as const);
  const [tab] = useTab<ReturnsTab>(tabs);
  const write = useAddressWrite();
  const choose = (next: ReturnsTab) =>
    write({
      tab: next === tabs[0] ? null : next,
      status: null,
      from: null,
      to: null,
      search: null,
    });

  // Drawn with one tab too, which names the returns listed. The two
  // share the row, each label wrapping on a narrow phone rather than
  // scrolling out of sight (the cut-text walk).
  const tabRow = (
    <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Tabs
        value={tab}
        onChange={(_, next: ReturnsTab) => choose(next)}
        aria-label={intl.formatMessage({
          id: 'layout.nav.returns',
          defaultMessage: 'Returns',
        })}
      >
        {tabs.map((id) => (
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

  return tab === 'customers' ? (
    <CustomerReturnsTab tabs={tabRow} />
  ) : (
    <SupplierReturnsTab tabs={tabRow} />
  );
}
