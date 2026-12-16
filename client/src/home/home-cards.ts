import type { SvgIconComponent } from '@mui/icons-material';
import AssignmentReturnOutlined from '@mui/icons-material/AssignmentReturnOutlined';
import CompareArrowsOutlined from '@mui/icons-material/CompareArrowsOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import HourglassBottomOutlined from '@mui/icons-material/HourglassBottomOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import MoveToInboxOutlined from '@mui/icons-material/MoveToInboxOutlined';
import OutboxOutlined from '@mui/icons-material/OutboxOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import PendingActionsOutlined from '@mui/icons-material/PendingActionsOutlined';
import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import VerifiedOutlined from '@mui/icons-material/VerifiedOutlined';
import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from 'react-intl';

import type { HomeCard } from '../api/types.gen';
import { NAV_LABELS } from '../layout/navigation';
import type { HomeKind } from '../lib/api-names';

/**
 * What is late in a kind (ADR-091): its tile's pill ("2 late"), its button
 * in the panel of what is late ("2 late orders to ship"), each saying late,
 * expired or out, since the panel's heading counts all three, and the list that
 * button opens, just the late ones, by the filter the server counts them
 * with.
 */
interface Late {
  pill: MessageDescriptor;
  button: MessageDescriptor;
  list: string;
  /**
   * The line under the panel while the tile is hidden, saying its late
   * items still show there (ADR-091, amended November 2026).
   */
  hidden: MessageDescriptor;
}

/**
 * What each Home tile is (ADR-058; ADR-091): its name, icon, the list it
 * opens (filtered and sorted as the server counted it, in the address),
 * what it says when there is nothing to do, and what is late in it.
 */
interface CardMeta {
  title: MessageDescriptor;
  /**
   * The page's name, before a title that alone does not say what it is
   * about (decision 47a): "Invoices · To issue", the word after it still
   * the filter's own; or, on Returns, its tab's list, "Returns to
   * suppliers · To ship back" (ADR-098, S11a).
   */
  page?: MessageDescriptor;
  empty: MessageDescriptor;
  icon: SvgIconComponent;
  /** The tile's list: exactly what the tile counted, the late first. */
  list: string;
  late?: Late;
  /**
   * Low stock's, with no reorder point set at all (ADR-085): its words and
   * the whole list, where one is set, in place of "Nothing low".
   */
  unset?: { empty: MessageDescriptor; list: string };
  /**
   * What the count counts, beside its figure, where the same name on a
   * filter counts another kind: Low stock's codes and Expiring soon's
   * lots at each place, "8 codes", "4 lots" (108a, #609). The figure is
   * the `<figure>` tag's, drawn large.
   */
  counted?: MessageDescriptor;
}

/**
 * A tile's name, the one the filter it opens shares, the plainer of the
 * two (ADR-091): the list's own message, so the two cannot drift, since
 * extracting one id with two texts fails. To ship and To receive name no
 * filter.
 */
const TITLES = defineMessages<HomeKind>({
  toShip: { id: 'home.card.toShip', defaultMessage: 'To ship' },
  toReceive: { id: 'home.card.toReceive', defaultMessage: 'To receive' },
  drafts: { id: 'orders.status.draft', defaultMessage: 'Draft' },
  expiring: { id: 'inventory.quick.expiring', defaultMessage: 'Expiring soon' },
  costsWaiting: { id: 'costs.waiting', defaultMessage: 'Waiting for a cost' },
  invoicesToIssue: {
    id: 'invoices.filter.toIssue',
    defaultMessage: 'To issue',
  },
  returnsOpen: { id: 'rmas.status.open', defaultMessage: 'Open' },
  toShipBack: {
    id: 'supplierReturns.status.open',
    defaultMessage: 'To ship back',
  },
  waitingForSupplier: {
    id: 'supplierReturns.status.sent',
    defaultMessage: 'Waiting for the supplier',
  },
  lent: { id: 'loans.status.lent', defaultMessage: 'Lent' },
  consignment: {
    id: 'loans.status.onConsignment',
    defaultMessage: 'On consignment',
  },
  borrowed: { id: 'loans.status.borrowed', defaultMessage: 'Borrowed' },
  production: {
    id: 'production.status.released',
    defaultMessage: 'In progress',
  },
  licences: {
    id: 'licences.filter.expiring',
    defaultMessage: 'Licences expiring',
  },
  lowStock: {
    id: 'inventory.reorder.filter.low',
    defaultMessage: 'Low stock',
  },
});

/** A quiet tile's words, under its name: a label, so no full stop. */
const EMPTY = defineMessages<HomeKind>({
  toShip: { id: 'home.empty.toShip', defaultMessage: 'No orders to ship' },
  toReceive: {
    id: 'home.empty.toReceive',
    defaultMessage: 'No orders to receive',
  },
  drafts: { id: 'home.empty.drafts', defaultMessage: 'No drafts' },
  expiring: {
    id: 'home.empty.expiring',
    defaultMessage: 'No lots expiring in {days} days',
  },
  costsWaiting: {
    id: 'home.empty.costsWaiting',
    defaultMessage: 'Every receipt has a cost',
  },
  invoicesToIssue: {
    id: 'home.empty.invoicesToIssue',
    defaultMessage: 'No invoices to issue',
  },
  returnsOpen: {
    id: 'home.empty.returnsOpen',
    defaultMessage: 'No open returns from customers',
  },
  toShipBack: {
    id: 'home.empty.toShipBack',
    defaultMessage: 'No returns to ship back',
  },
  waitingForSupplier: {
    id: 'home.empty.waitingForSupplier',
    defaultMessage: 'No returns waiting for a supplier',
  },
  lent: { id: 'home.empty.lent', defaultMessage: 'Nothing lent' },
  consignment: {
    id: 'home.empty.consignment',
    defaultMessage: 'Nothing on consignment',
  },
  borrowed: { id: 'home.empty.borrowed', defaultMessage: 'Nothing borrowed' },
  production: {
    id: 'home.empty.production',
    defaultMessage: 'No runs in progress',
  },
  licences: {
    id: 'home.empty.licences',
    defaultMessage: 'None expiring in 60 days',
  },
  lowStock: { id: 'home.empty.lowStock', defaultMessage: 'Nothing low' },
});

/**
 * Returns' two lists, each tab's own name (ADR-098, S11a, S13a): before a
 * returns tile's filter word, which alone says neither whose returns
 * they are nor which way the goods go.
 */
const RETURNS_LISTS = defineMessages({
  customers: {
    id: 'rmas.list.label',
    defaultMessage: 'Returns from customers',
  },
  suppliers: {
    id: 'supplierReturns.list.label',
    defaultMessage: 'Returns to suppliers',
  },
});

const LOW_STOCK_UNSET = defineMessages({
  empty: {
    id: 'home.empty.lowStockUnset',
    defaultMessage: 'No reorder points set yet',
  },
});

const PILLS = defineMessages({
  late: {
    id: 'home.count.late',
    defaultMessage: '{count, plural, other {# late}}',
  },
  expiredLots: {
    id: 'home.count.expired',
    defaultMessage: '{count, plural, other {# expired}}',
  },
  expiredLicences: {
    id: 'home.count.expiredLicences',
    defaultMessage: '{count, plural, other {# expired}}',
  },
  out: {
    id: 'home.count.out',
    defaultMessage: '{count, plural, other {# out}}',
  },
});

/** The figure in its tag, which the tile draws large: `<figure>8</figure> codes`. */
const COUNTED = defineMessages({
  codes: {
    id: 'home.tile.codes',
    defaultMessage:
      '{count, plural, one {<figure>#</figure> code} other {<figure>#</figure> codes}}',
  },
  lots: {
    id: 'home.tile.lots',
    defaultMessage:
      '{count, plural, one {<figure>#</figure> lot} other {<figure>#</figure> lots}}',
  },
});

/** The number in bold, as the panel draws it: `<b>2</b> late orders to ship`. */
const BUTTONS = defineMessages({
  toShip: {
    id: 'home.late.toShip',
    defaultMessage:
      '{count, plural, one {<b>#</b> late order to ship} other {<b>#</b> late orders to ship}}',
  },
  toReceive: {
    id: 'home.late.toReceive',
    defaultMessage:
      '{count, plural, one {<b>#</b> late order to receive} other {<b>#</b> late orders to receive}}',
  },
  lowStock: {
    id: 'home.late.lowStock',
    defaultMessage:
      '{count, plural, one {<b>#</b> item out of stock} other {<b>#</b> items out of stock}}',
  },
  expiring: {
    id: 'home.late.expiring',
    defaultMessage:
      '{count, plural, one {<b>#</b> expired lot} other {<b>#</b> expired lots}}',
  },
  lent: {
    id: 'home.late.lent',
    defaultMessage:
      '{count, plural, one {<b>#</b> lent record late back} other {<b>#</b> lent records late back}}',
  },
  consignment: {
    id: 'home.late.consignment',
    defaultMessage:
      '{count, plural, one {<b>#</b> consignment record past its report day} other {<b>#</b> consignment records past their report day}}',
  },
  borrowed: {
    id: 'home.late.borrowed',
    defaultMessage:
      '{count, plural, one {<b>#</b> borrowed record late to give back} other {<b>#</b> borrowed records late to give back}}',
  },
  licences: {
    id: 'home.late.licences',
    defaultMessage:
      '{count, plural, one {<b>#</b> expired licence} other {<b>#</b> expired licences}}',
  },
});

/**
 * A hidden tile's late items, which the panel still holds, by name and
 * number, one as "its 1 late order".
 */
const HIDDEN_LATE = defineMessages({
  orders: {
    id: 'home.late.hidden.orders',
    defaultMessage:
      '{count, plural, one {{name} is hidden; its # late order still shows here} other {{name} is hidden; its # late orders still show here}}',
  },
  out: {
    id: 'home.late.hidden.out',
    defaultMessage:
      '{count, plural, one {{name} is hidden; its # item out of stock still shows here} other {{name} is hidden; its # items out of stock still show here}}',
  },
  expiredLots: {
    id: 'home.late.hidden.expiredLots',
    defaultMessage:
      '{count, plural, one {{name} is hidden; its # expired lot still shows here} other {{name} is hidden; its # expired lots still show here}}',
  },
  records: {
    id: 'home.late.hidden.records',
    defaultMessage:
      '{count, plural, one {{name} is hidden; its # late record still shows here} other {{name} is hidden; its # late records still show here}}',
  },
  expiredLicences: {
    id: 'home.late.hidden.expiredLicences',
    defaultMessage:
      '{count, plural, one {{name} is hidden; its # expired licence still shows here} other {{name} is hidden; its # expired licences still show here}}',
  },
});

/** In the order of a working day, the server's (ADR-091). */
export const CARDS: Record<HomeKind, CardMeta> = {
  toShip: {
    title: TITLES.toShip,
    empty: EMPTY.toShip,
    icon: LocalShippingOutlined,
    // Still to ship, which only a confirmed order can be; Orders runs it
    // soonest first, the late leading (ADR-091).
    list: '/orders?direction=sale&outstanding=1',
    late: {
      pill: PILLS.late,
      button: BUTTONS.toShip,
      list: '/orders?direction=sale&outstanding=1&late=1',
      hidden: HIDDEN_LATE.orders,
    },
  },
  toReceive: {
    title: TITLES.toReceive,
    empty: EMPTY.toReceive,
    icon: MoveToInboxOutlined,
    list: '/orders?direction=purchase&outstanding=1',
    late: {
      pill: PILLS.late,
      button: BUTTONS.toReceive,
      list: '/orders?direction=purchase&outstanding=1&late=1',
      hidden: HIDDEN_LATE.orders,
    },
  },
  // Orders · Draft (ADR-091, amended November 2026): hidden until the
  // person shows it, and never late, so nothing in the panel. Oldest
  // first, the forgotten draft at the top (ADR-057's amendment).
  drafts: {
    title: TITLES.drafts,
    page: NAV_LABELS.orders,
    empty: EMPTY.drafts,
    icon: EditNoteOutlined,
    list: '/orders?status=draft&order=asc',
  },
  // After To receive on the page, as the server orders it (ADR-085).
  lowStock: {
    title: TITLES.lowStock,
    empty: EMPTY.lowStock,
    icon: Inventory2Outlined,
    list: '/inventory?tab=reorder&status=low',
    // Out: nothing usable and nothing coming (ADR-085).
    late: {
      pill: PILLS.out,
      button: BUTTONS.lowStock,
      list: '/inventory?tab=reorder&status=out',
      hidden: HIDDEN_LATE.out,
    },
    unset: {
      empty: LOW_STOCK_UNSET.empty,
      list: '/inventory?tab=reorder',
    },
    counted: COUNTED.codes,
  },
  expiring: {
    title: TITLES.expiring,
    empty: EMPTY.expiring,
    icon: HourglassBottomOutlined,
    // The Lot view, soonest first, the expired on top (ADR-091, amended
    // by ADR-093): a row per lot at each place, as the tile counts them.
    list: '/inventory?group=lot&expiring=1',
    late: {
      pill: PILLS.expiredLots,
      button: BUTTONS.expiring,
      list: '/inventory?group=lot&expiring=1&expired=1',
      hidden: HIDDEN_LATE.expiredLots,
    },
    counted: COUNTED.lots,
  },
  costsWaiting: {
    title: TITLES.costsWaiting,
    page: NAV_LABELS.stockValue,
    empty: EMPTY.costsWaiting,
    icon: PaidOutlined,
    // Stock value's Waiting for a cost, the rows the server counts, where
    // a cost is set (ADR-091): the page opened at that list, not its top,
    // by Help's id for its section on it (#505's 8).
    list: '/costs#costs',
  },
  invoicesToIssue: {
    title: TITLES.invoicesToIssue,
    page: NAV_LABELS.invoices,
    empty: EMPTY.invoicesToIssue,
    icon: DescriptionOutlined,
    list: '/invoices?status=draft',
  },
  // Returns, From customers, Open chosen: the customers' returns, the
  // list named first (ADR-098, S13a).
  returnsOpen: {
    title: TITLES.returnsOpen,
    page: RETURNS_LISTS.customers,
    empty: EMPTY.returnsOpen,
    icon: AssignmentReturnOutlined,
    list: '/return-authorizations?status=open',
  },
  // Returns, To suppliers, a status each (ADR-098, S11a): two tiles,
  // never one with two chips, since a tile opens one filter whose rows
  // are its count. Hidden until shown, as Drafts is, and never late. The
  // list runs each oldest first: to ship back by the day raised, waiting
  // by the day shipped back.
  toShipBack: {
    title: TITLES.toShipBack,
    page: RETURNS_LISTS.suppliers,
    empty: EMPTY.toShipBack,
    icon: OutboxOutlined,
    list: '/return-authorizations?tab=suppliers&status=open',
  },
  waitingForSupplier: {
    title: TITLES.waitingForSupplier,
    page: RETURNS_LISTS.suppliers,
    empty: EMPTY.waitingForSupplier,
    icon: PendingActionsOutlined,
    list: '/return-authorizations?tab=suppliers&status=sent',
  },
  // Lent and borrowed · Lent (ADR-099, S16a; the v4 board): the Lent
  // tab with Lent chosen, one filter whose rows are its count, as every
  // tile opens; late, that tab with Late chosen. Hidden until shown, its
  // late records still in the panel, theirs to bring back.
  lent: {
    title: TITLES.lent,
    page: NAV_LABELS.lentAndBorrowed,
    empty: EMPTY.lent,
    icon: CompareArrowsOutlined,
    list: '/lent-records?status=lent',
    late: {
      pill: PILLS.late,
      button: BUTTONS.lent,
      list: '/lent-records?status=late',
      hidden: HIDDEN_LATE.records,
    },
  },
  // Lent and borrowed · On consignment (ADR-099, amended, CS10a): the
  // On consignment tab with On consignment chosen, and with Late chosen
  // for the stores past their next report due, by the list's own Late.
  // Hidden until shown, its late line still in the panel (ADR-091).
  consignment: {
    title: TITLES.consignment,
    page: NAV_LABELS.lentAndBorrowed,
    empty: EMPTY.consignment,
    icon: StorefrontOutlined,
    list: '/lent-records?tab=consignment&status=lent',
    late: {
      pill: PILLS.late,
      button: BUTTONS.consignment,
      list: '/lent-records?tab=consignment&status=late',
      hidden: HIDDEN_LATE.records,
    },
  },
  // Lent and borrowed · Borrowed (ADR-099, S16a): the Borrowed tab with
  // Borrowed chosen, and with Late chosen for what is ours to give back,
  // a line apart from Lent's since someone else acts. Hidden until shown.
  borrowed: {
    title: TITLES.borrowed,
    page: NAV_LABELS.lentAndBorrowed,
    empty: EMPTY.borrowed,
    icon: CompareArrowsOutlined,
    list: '/lent-records?tab=borrowed&status=borrowed',
    late: {
      pill: PILLS.late,
      button: BUTTONS.borrowed,
      list: '/lent-records?tab=borrowed&status=late',
      hidden: HIDDEN_LATE.records,
    },
  },
  production: {
    title: TITLES.production,
    page: NAV_LABELS.production,
    empty: EMPTY.production,
    icon: PrecisionManufacturingOutlined,
    list: '/production?status=released',
  },
  licences: {
    title: TITLES.licences,
    empty: EMPTY.licences,
    icon: VerifiedOutlined,
    // Expiring soon, the expired among them, soonest first (ADR-091, #460).
    list: '/licences?expiring=1',
    late: {
      pill: PILLS.expiredLicences,
      button: BUTTONS.licences,
      list: '/licences?expiring=1&expired=1',
      hidden: HIDDEN_LATE.expiredLicences,
    },
  },
};

/** A card this build knows how to show. */
export type KnownCard = HomeCard & { kind: HomeKind };

/**
 * Whether this build has a card for it. A server deployed after the tab
 * opened may send a kind the tab has never heard of: Home skips it rather
 * than crash, so a new card reaches an open tab as nothing until it
 * reloads, with no API revision raised for it (ADR-081). oasdiff still
 * reports the new value, which goes in server/openapi-breaking-accepted.txt
 * with this as its reason.
 */
export function isKnownCard(card: HomeCard): card is KnownCard {
  return Object.hasOwn(CARDS, card.kind);
}

/**
 * A tile's icon badge (ADR-091): red while anything in it is late, grey
 * while it is quiet, else the accent's.
 */
export const BADGE = {
  late: { bgcolor: 'tone.critical.bg', color: 'tone.critical.fg' },
  quiet: { bgcolor: 'tone.neutral.bg', color: 'text.secondary' },
  busy: { bgcolor: 'surface.chosen', color: 'primary.main' },
} as const;

/** With values, so it takes them. */
const SUMMARY = defineMessages<'line'>({
  line: { id: 'home.customise.summary', defaultMessage: '{count} · {status}' },
});

/**
 * A tile's words (ADR-091): its name, the page's first where the tile has
 * one; its count, as the reader writes numbers, with what it counts where
 * the tile says (108a); and its status, the quiet
 * words with nothing to do (Low stock's own where no reorder point is
 * set, ADR-085), else what is late in it, else none. With them, its
 * badge's tone, and the count and status in one line, "4 · 1 late", or
 * the quiet words alone. Home's tile and Customise Home's card say and
 * draw the same.
 */
export function tileWords(
  intl: IntlShape,
  card: KnownCard,
  expiringWithin: number,
) {
  const meta = CARDS[card.kind];
  const quiet = card.count === 0;
  const late = meta.late && card.late > 0 ? card.late : 0;
  // Nothing watched, not nothing low (ADR-085).
  const unset = card.anyPoint === false ? meta.unset : undefined;
  const name = intl.formatMessage(meta.title);
  const title = meta.page
    ? intl.formatMessage(
        { id: 'home.tile.ofPage', defaultMessage: '{page} · {name}' },
        { page: intl.formatMessage(meta.page), name },
      )
    : name;
  const status = quiet
    ? intl.formatMessage(unset?.empty ?? meta.empty, { days: expiringWithin })
    : late && meta.late
      ? intl.formatMessage(meta.late.pill, { count: late })
      : null;
  const count = meta.counted
    ? intl.formatMessage(meta.counted, {
        count: card.count,
        figure: (chunks: string[]) => chunks.join(''),
      })
    : intl.formatNumber(card.count);
  return {
    title,
    count,
    status,
    quiet,
    late,
    unset,
    tone: late ? 'late' : quiet ? 'quiet' : 'busy',
    summary: quiet
      ? status
      : status
        ? intl.formatMessage(SUMMARY.line, { count, status })
        : count,
  } as const;
}
