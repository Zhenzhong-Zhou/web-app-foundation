import { defineMessages, type MessageDescriptor } from 'react-intl';

import type { LookupResult } from '../api/types.gen';
import { NAV_LABELS } from '../layout/navigation';
import type { LentRecordKind, LookupKind } from '../lib/api-names';

/** Each kind's heading in the results (ADR-056). */
export const KIND_LABELS: Record<LookupKind, MessageDescriptor> =
  defineMessages({
    order: { id: 'search.kind.order', defaultMessage: 'Orders' },
    invoice: { id: 'search.kind.invoice', defaultMessage: 'Invoices' },
    creditNote: {
      id: 'search.kind.creditNote',
      defaultMessage: 'Credit notes',
    },
    lot: { id: 'search.kind.lot', defaultMessage: 'Lots' },
    item: { id: 'search.kind.item', defaultMessage: 'Items' },
    partner: { id: 'search.kind.partner', defaultMessage: 'Partners' },
    productionRun: {
      id: 'search.kind.productionRun',
      defaultMessage: 'Production runs',
    },
    returnAuthorization: {
      id: 'search.kind.returnAuthorization',
      defaultMessage: 'Returns',
    },
    supplierReturn: {
      id: 'search.kind.supplierReturn',
      defaultMessage: 'Supplier returns',
    },
    lentRecord: {
      id: 'search.kind.lentRecord',
      defaultMessage: 'Lent records',
    },
    borrowedRecord: {
      id: 'search.kind.borrowedRecord',
      defaultMessage: 'Borrowed records',
    },
  });

/**
 * Each kind as one of it, beside a result under Close matches, whose
 * heading no longer names it: "MCS-001 · Lot" (#654). Keyed by the kind,
 * so a kind the server adds fails the build until it is named here
 * (#825's 54).
 */
export const KIND_ONE: Record<LookupKind, MessageDescriptor> = defineMessages({
  order: { id: 'search.kindOne.order', defaultMessage: 'Order' },
  invoice: { id: 'search.kindOne.invoice', defaultMessage: 'Invoice' },
  creditNote: {
    id: 'search.kindOne.creditNote',
    defaultMessage: 'Credit note',
  },
  lot: { id: 'search.kindOne.lot', defaultMessage: 'Lot' },
  item: { id: 'search.kindOne.item', defaultMessage: 'Item' },
  partner: { id: 'search.kindOne.partner', defaultMessage: 'Partner' },
  productionRun: {
    id: 'search.kindOne.productionRun',
    defaultMessage: 'Production run',
  },
  returnAuthorization: {
    id: 'search.kindOne.returnAuthorization',
    defaultMessage: 'Return',
  },
  supplierReturn: {
    id: 'search.kindOne.supplierReturn',
    defaultMessage: 'Supplier return',
  },
  lentRecord: {
    id: 'search.kindOne.lentRecord',
    defaultMessage: 'Lent record',
  },
  borrowedRecord: {
    id: 'search.kindOne.borrowedRecord',
    defaultMessage: 'Borrowed record',
  },
});

/**
 * Whether this build knows the kind (ADR-099, S14a). A server deployed
 * after the tab opened may find a kind the tab has never heard of: the
 * box leaves that group out rather than crash on its missing words, as
 * Home leaves out a tile kind it does not know (isKnownCard), so the next
 * kind needs no new API revision for the lookup.
 */
export function isKnownKind(kind: string): kind is LookupKind {
  return Object.hasOwn(KIND_LABELS, kind);
}

/**
 * What each kind's "Show all" names: the page it opens, as the menu names
 * it (#149). A lot's opens Inventory, so it says Inventory, not Lots; a
 * production run's, Production, not Production runs.
 */
export const LIST_LABELS: Record<LookupKind, MessageDescriptor> = {
  ...KIND_LABELS,
  lot: NAV_LABELS.inventory,
  productionRun: NAV_LABELS.production,
  lentRecord: NAV_LABELS.lentAndBorrowed,
  borrowedRecord: NAV_LABELS.lentAndBorrowed,
};

/** Where a result opens. */
export function pathOf(kind: LookupKind, result: LookupResult): string {
  switch (kind) {
    case 'order':
      return `/orders/${result.id}`;
    case 'invoice':
      return `/invoices/${result.id}`;
    case 'creditNote':
      return `/credit-notes/${result.id}`;
    case 'lot':
      return `/lots/${result.id}`;
    case 'item':
      return `/items/${result.productId ?? ''}`;
    case 'partner':
      return `/partners/${result.id}`;
    case 'productionRun':
      return `/production/${result.id}`;
    case 'returnAuthorization':
      return `/return-authorizations/${result.id}`;
    case 'supplierReturn':
      return `/supplier-returns/${result.id}`;
    case 'lentRecord':
      return `/lent-records/${result.id}`;
    case 'borrowedRecord':
      return `/borrowed-records/${result.id}`;
  }
}

/**
 * The list that searches the same way, for "Show all", with the query in
 * its address; null where there is none. A lent record's opens the tab of
 * its kind, `lentKind` (ADR-099, amended, R9).
 */
export function listOf(
  kind: LookupKind,
  query: string,
  lentKind: LentRecordKind | null = null,
): string | null {
  const search = `search=${encodeURIComponent(query)}`;
  switch (kind) {
    case 'order':
      return `/orders?${search}`;
    case 'invoice':
      return `/invoices?${search}`;
    case 'lot':
      // The Lot view, since it was a lot that was looked for (ADR-093).
      return `/inventory?group=lot&${search}`;
    case 'item':
      // On All, discontinued items included, so whatever the top bar found
      // is on the list (ADR-092, amending ADR-056).
      return `/items?tab=all&discontinued=include&${search}`;
    case 'partner':
      return `/partners?${search}`;
    case 'productionRun':
      return `/production?${search}`;
    case 'returnAuthorization':
      return `/return-authorizations?${search}`;
    case 'creditNote':
      return `/credit-notes?${search}`;
    // Returns, To suppliers (ADR-098, R8).
    case 'supplierReturn':
      return `/return-authorizations?tab=suppliers&${search}`;
    // Lent and borrowed, each on its own tab (ADR-099, R8).
    case 'lentRecord':
      return lentKind === 'consignment'
        ? `/lent-records?tab=consignment&${search}`
        : `/lent-records?${search}`;
    case 'borrowedRecord':
      return `/lent-records?tab=borrowed&${search}`;
  }
}
