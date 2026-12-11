import { useEffect } from 'react';

import type { RecentEntry } from '../api/types.gen';
import { api } from './api';

/**
 * A record recently opened, generated from the server's OpenAPI document
 * (ADR-068). Its title is null where the record has no name yet, as a
 * draft invoice has none.
 */
export type { RecentEntry } from '../api/types.gen';

/** The kinds of record whose opening is remembered (ADR-058). */
export type RecentKind = RecentEntry['kind'];

/** Where each kind's page is. */
export const RECENT_PATHS: Record<RecentKind, (id: string) => string> = {
  order: (id) => `/orders/${id}`,
  invoice: (id) => `/invoices/${id}`,
  lot: (id) => `/lots/${id}`,
  product: (id) => `/items/${id}`,
  partner: (id) => `/partners/${id}`,
  run: (id) => `/production/${id}`,
  return: (id) => `/return-authorizations/${id}`,
  priceList: (id) => `/settings/price-lists/${id}`,
  supplierReturn: (id) => `/supplier-returns/${id}`,
  lentRecord: (id) => `/lent-records/${id}`,
  borrowedRecord: (id) => `/borrowed-records/${id}`,
};

/**
 * Whether this build knows the entry's kind (ADR-099, S14a). A server
 * deployed after the tab opened may remember a kind the tab has never
 * heard of: Recently opened leaves that entry out rather than crash on its
 * missing words, icon and page, as Home leaves out a tile kind it does
 * not know (isKnownCard), so the next kind needs no new API revision.
 */
export function isKnownRecent(entry: RecentEntry): boolean {
  return Object.hasOwn(RECENT_PATHS, entry.kind);
}

/**
 * A record page reports that it opened, once its record has loaded
 * (ADR-058): once per record, and never in the way. A failure to remember
 * is not the person's problem, so it is not shown.
 */
export function useRecordOpened(
  kind: RecentKind,
  id: string | undefined,
  loaded: boolean,
): void {
  useEffect(() => {
    if (!id || !loaded) return;
    api('/recent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, id }),
    }).catch(() => undefined);
  }, [kind, id, loaded]);
}
