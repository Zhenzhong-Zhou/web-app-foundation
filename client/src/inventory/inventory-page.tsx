import { Box, Tab, Tabs } from '@mui/material';
import { defineMessages, useIntl } from 'react-intl';
import { useMatch, useNavigate } from 'react-router-dom';

import { useTab } from '../lib/use-tab';
import { COUNT_SHEETS_PATH } from './count-sheet-words';
import { CountSheetsTab } from './count-sheets-tab';
import { ReorderPointsTab } from './reorder-points-tab';
import { StockTab } from './stock-tab';

/**
 * Inventory's three views (ADR-085, ADR-101): what is where, what runs
 * short, and a place counted.
 */
const INVENTORY_TABS = ['stock', 'reorder', 'count-sheets'] as const;
type InventoryTab = (typeof INVENTORY_TABS)[number];

/** The two kept as `?tab=`; Count sheets has a path of its own. */
const ADDRESS_TABS = ['stock', 'reorder'] as const;
type AddressTab = (typeof ADDRESS_TABS)[number];

/** Reorder was Reorder points (ADR-093): an address kept from then opens it. */
const RENAMED = { 'reorder-points': 'reorder' } as const;

const TAB_LABEL = defineMessages<InventoryTab>({
  stock: { id: 'inventory.tab.stock', defaultMessage: 'Stock' },
  reorder: { id: 'inventory.tab.reorder', defaultMessage: 'Reorder' },
  'count-sheets': {
    id: 'inventory.tab.countSheets',
    defaultMessage: 'Count sheets',
  },
});

/**
 * Inventory: Stock, Reorder beside it (ADR-085, ADR-093), the open one in
 * the address as `?tab=` (useTab), and Count sheets (ADR-101), at
 * `/inventory/count-sheets`, since each sheet's page is under it. Each tab
 * draws the page's header with its own actions, then the tabs, then its
 * list; only the open one is drawn, so the tabs name no panel.
 *
 * To or from Count sheets is a page of its own in the history, so the
 * browser's Back returns to the tab before as it was, and neither takes
 * the other's filters.
 */
export function InventoryPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const onCountSheets = useMatch(COUNT_SHEETS_PATH) !== null;
  const [addressTab, setAddressTab] = useTab<AddressTab>(ADDRESS_TABS, {
    renamed: RENAMED,
  });
  const tab: InventoryTab = onCountSheets ? 'count-sheets' : addressTab;

  const choose = (next: InventoryTab) => {
    if (next === 'count-sheets') void navigate(COUNT_SHEETS_PATH);
    else if (onCountSheets) {
      void navigate(next === 'stock' ? '/inventory' : `/inventory?tab=${next}`);
    } else setAddressTab(next);
  };

  const tabs = (
    <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Tabs
        value={tab}
        onChange={(_, next: InventoryTab) => choose(next)}
        aria-label={intl.formatMessage({
          id: 'layout.nav.inventory',
          defaultMessage: 'Inventory',
        })}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
      >
        {INVENTORY_TABS.map((id) => (
          <Tab key={id} value={id} label={intl.formatMessage(TAB_LABEL[id])} />
        ))}
      </Tabs>
    </Box>
  );

  switch (tab) {
    case 'stock':
      return <StockTab tabs={tabs} />;
    case 'reorder':
      return <ReorderPointsTab tabs={tabs} />;
    case 'count-sheets':
      return <CountSheetsTab tabs={tabs} />;
  }
}
