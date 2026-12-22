import type { ChipProps } from '@mui/material';

import type {
  BomStatus,
  BorrowedRecordStatus,
  CountSheetResult,
  CountSheetStatus,
  InvitationLinkStatus,
  InvoiceStatus,
  LentRecordStatus,
  OrderFulfillment,
  OrderStatus,
  ReorderStatus,
  ReturnAuthorizationStatus,
  RunStatus,
  SupplierReturnStatus,
} from '../lib/api-names';
import type { ToneName } from './tokens';

/**
 * Every status the app shows, and its tone (ADR-055): one table, so a
 * status reads the same wherever it appears and two modules cannot give
 * one meaning two colours. A page asks this table and passes the tone to
 * StatusChip; it never picks a colour.
 *
 * Info is the normal state of something in progress, so it is the most
 * common tone and the quietest of the coloured ones. Warning and critical
 * are kept for what needs someone.
 */
export const STATUS_TONES: {
  order: Record<OrderStatus, ToneName>;
  orderFulfillment: Record<OrderFulfillment, ToneName>;
  invoice: Record<InvoiceStatus, ToneName>;
  returnAuthorization: Record<ReturnAuthorizationStatus, ToneName>;
  supplierReturn: Record<SupplierReturnStatus, ToneName>;
  lentRecord: Record<LentRecordStatus, ToneName>;
  borrowedRecord: Record<BorrowedRecordStatus, ToneName>;
  countSheet: Record<CountSheetStatus, ToneName>;
  countSheetLine: Record<CountSheetResult | 'moved', ToneName>;
  run: Record<RunStatus, ToneName>;
  recipe: Record<BomStatus, ToneName>;
  invitation: Record<InvitationLinkStatus, ToneName>;
  reorder: Record<ReorderStatus, ToneName>;
  itemNames: Record<'met' | 'new', ToneName>;
} = {
  order: {
    draft: 'neutral',
    confirmed: 'info',
    fulfilled: 'positive',
    cancelled: 'neutral',
  },
  // Beside a confirmed order's status (#605): nothing yet quiet, under way
  // as Confirmed is, and everything in as a closed order is.
  orderFulfillment: { none: 'neutral', part: 'info', all: 'positive' },
  invoice: { draft: 'neutral', issued: 'info', voided: 'critical' },
  returnAuthorization: {
    open: 'info',
    closed: 'neutral',
    cancelled: 'neutral',
  },
  // A supplier return (ADR-098): to ship back and waiting for the
  // supplier are under way, as an open RMA is; closed and cancelled quiet.
  supplierReturn: {
    open: 'info',
    sent: 'info',
    closed: 'neutral',
    cancelled: 'neutral',
  },
  // A lent or borrowed record (ADR-099): to hand over, lent and borrowed
  // under way, as a supplier return to ship back is; closed and cancelled
  // quiet. Late is its own chip beside the day, in red.
  lentRecord: {
    to_hand_over: 'info',
    lent: 'info',
    closed: 'neutral',
    cancelled: 'neutral',
  },
  borrowedRecord: { borrowed: 'info', closed: 'neutral', cancelled: 'neutral' },
  // A count sheet (ADR-101): under way, then waiting for whoever may
  // correct counts, in warning; written once submitted.
  countSheet: {
    counting: 'info',
    to_review: 'warning',
    submitted: 'positive',
    cancelled: 'neutral',
  },
  // Its lines (ADR-101): over and short as the board draws them, and one
  // that moved, or that cannot be written, in warning.
  countSheetLine: {
    matches: 'positive',
    over: 'info',
    short: 'critical',
    not_counted: 'neutral',
    moved: 'warning',
  },
  run: {
    draft: 'neutral',
    released: 'info',
    completed: 'positive',
    cancelled: 'neutral',
  },
  recipe: { draft: 'neutral', active: 'info', archived: 'neutral' },
  // A link that is out, quietly; one that needs the inviter, in warning.
  invitation: {
    emailed: 'info',
    copied: 'info',
    notSent: 'warning',
    ended: 'warning',
  },
  // Against a reorder point (ADR-085): out is late, as an overdue order is.
  reorder: {
    out: 'critical',
    low: 'warning',
    enough: 'positive',
    discontinued: 'neutral',
  },
  // Choosing the items' language (ADR-054, amended for #531): a required
  // language met by the own names, and a row the list gained when it was
  // read again.
  itemNames: { met: 'positive', new: 'info' },
};

/**
 * The chip colour the theme draws each tone with (theme/index.ts), for
 * StatusChip and for anything else that takes a chip colour, such as
 * PageHeader's status. Here rather than beside StatusChip: a component
 * file that also exports a constant breaks React's fast refresh.
 */
export const COLOR_OF_TONE: Record<ToneName, ChipProps['color']> = {
  neutral: 'default',
  info: 'info',
  positive: 'success',
  warning: 'warning',
  critical: 'error',
};
