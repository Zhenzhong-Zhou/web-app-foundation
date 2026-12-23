import {
  BORROWED_PURPOSE_WORDS,
  LENT_PURPOSE_WORDS,
  LENT_RECORD_KIND_WORDS,
} from '../../common/lent-record-words';
import {
  LOT_CHANGE_WORDS,
  MOVEMENT_REASON_WORDS,
} from '../../common/movement-reasons';
import { PRODUCT_TYPE_WORDS } from '../../common/product-types';
import {
  SUPPLIER_RETURN_ANSWER_WORDS,
  SUPPLIER_RETURN_REASON_WORDS,
} from '../../common/supplier-return-words';
import type {
  IdleSignOutScope,
  LicencePolicy,
  LotExpiry,
  NumberingReset,
  OrderDirection,
  OrderStatus,
  OrganizationRail,
  PaperSize,
  ReorderRule,
  ReorderSource,
  ReturnResolution,
  SupplierCreditKind,
} from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import type { PartnerKind } from '../../shared/partner-kinds';
import type { SystemRole } from '../authorization/permissions';
import type { ReferenceKind } from './audit-references';

/**
 * How a value reads (ADR-076). `text` is shown as recorded: typed words,
 * numbers and codes. `dayAfter` is a range's end, the start of the day
 * after its last (ADR-057), read as that last day. A `set` reads each
 * stored code as its word.
 */
export type Reader =
  | 'text'
  | 'day'
  | 'dayAfter'
  | 'boolean'
  | 'language'
  | 'country'
  | 'timeZone'
  | 'action'
  | 'permission'
  | 'reference'
  | { set: Record<string, Translatable> }
  | { file: Translatable | null };

/** What a payload key is called, and how its value reads. */
export interface FieldSpec {
  name: Translatable;
  read: Reader;
}

/**
 * status: an order's, and Reorder points' Low and Out, which an export of
 * that list names as its filter (ADR-085).
 */
const STATUS_WORDS: Record<OrderStatus | 'low' | 'out', Translatable> = {
  draft: t({ id: 'audit.value.status.draft', defaultMessage: 'Draft' }),
  confirmed: t({
    id: 'audit.value.status.confirmed',
    defaultMessage: 'Confirmed',
  }),
  fulfilled: t({
    id: 'audit.value.status.fulfilled',
    defaultMessage: 'Completed',
  }),
  cancelled: t({
    id: 'audit.value.status.cancelled',
    defaultMessage: 'Cancelled',
  }),
  low: t({ id: 'audit.value.status.low', defaultMessage: 'Low' }),
  out: t({ id: 'audit.value.status.out', defaultMessage: 'Out' }),
};

/** direction */
const DIRECTION_WORDS: Record<OrderDirection, Translatable> = {
  purchase: t({
    id: 'audit.value.direction.purchase',
    defaultMessage: 'Purchase',
  }),
  sale: t({ id: 'audit.value.direction.sale', defaultMessage: 'Sale' }),
};

/** resolution */
const RESOLUTION_WORDS: Record<ReturnResolution, Translatable> = {
  credit: t({ id: 'audit.value.resolution.credit', defaultMessage: 'Credit' }),
  replace: t({
    id: 'audit.value.resolution.replace',
    defaultMessage: 'Replace',
  }),
  none: t({ id: 'audit.value.resolution.none', defaultMessage: 'None' }),
};

/** answer: a supplier return line's (ADR-098, R5). */
const ANSWER_WORDS = SUPPLIER_RETURN_ANSWER_WORDS;

/** creditKind: how a supplier's credit came (ADR-098, 13a). */
const CREDIT_KIND_WORDS: Record<SupplierCreditKind, Translatable> = {
  credit_note: t({
    id: 'audit.value.creditKind.creditNote',
    defaultMessage: 'Credit note',
  }),
  refund: t({ id: 'audit.value.creditKind.refund', defaultMessage: 'Refund' }),
  off_invoice: t({
    id: 'audit.value.creditKind.offInvoice',
    defaultMessage: 'Taken off their invoice',
  }),
};

/** policy */
const POLICY_WORDS: Record<LicencePolicy, Translatable> = {
  block: t({ id: 'audit.value.policy.block', defaultMessage: 'Refuse' }),
  override: t({
    id: 'audit.value.policy.override',
    defaultMessage: 'Allow with a reason',
  }),
  allow: t({ id: 'audit.value.policy.allow', defaultMessage: 'Allow' }),
};

/** scope */
const SCOPE_WORDS: Record<IdleSignOutScope, Translatable> = {
  unticked: t({
    id: 'audit.value.scope.unticked',
    defaultMessage: 'Those who did not tick Keep me signed in',
  }),
  everyone: t({ id: 'audit.value.scope.everyone', defaultMessage: 'Everyone' }),
};

/** rail */
const RAIL_WORDS: Record<OrganizationRail, Translatable> = {
  dark: t({ id: 'audit.value.rail.dark', defaultMessage: 'Dark' }),
  light: t({ id: 'audit.value.rail.light', defaultMessage: 'Light' }),
};

/** expiry: a lot's, one of three (ADR-094, R8), as Edit lot details says it. */
const LOT_EXPIRY_WORDS: Record<LotExpiry, Translatable> = {
  date: t({ id: 'audit.value.expiry.date', defaultMessage: 'On a date' }),
  unknown: t({
    id: 'audit.value.expiry.unknown',
    defaultMessage: 'Not known yet',
  }),
  none: t({ id: 'audit.value.expiry.none', defaultMessage: 'Doesn’t expire' }),
};

/** paper */
const PAPER_WORDS: Record<PaperSize, Translatable> = {
  letter: t({ id: 'audit.value.paper.letter', defaultMessage: 'Letter' }),
  a4: t({ id: 'audit.value.paper.a4', defaultMessage: 'A4' }),
};

/** source */
const SOURCE_WORDS: Record<ReorderSource, Translatable> = {
  bought: t({ id: 'audit.value.source.bought', defaultMessage: 'Bought' }),
  made: t({ id: 'audit.value.source.made', defaultMessage: 'Made' }),
};

/** rule */
const RULE_WORDS: Record<ReorderRule, Translatable> = {
  just_enough: t({
    id: 'audit.value.rule.justEnough',
    defaultMessage: 'Just enough',
  }),
  fixed: t({
    id: 'audit.value.rule.fixed',
    defaultMessage: 'A fixed quantity',
  }),
  maximum: t({
    id: 'audit.value.rule.maximum',
    defaultMessage: 'Up to a maximum',
  }),
};

/** list */
const LIST_WORDS: Record<string, Translatable> = {
  price_list: t({
    id: 'audit.value.list.priceList',
    defaultMessage: 'A price list',
  }),
  invoices: t({ id: 'audit.value.list.invoices', defaultMessage: 'Invoices' }),
  'credit-notes': t({
    id: 'audit.value.list.creditNotes',
    defaultMessage: 'Credit notes',
  }),
  orders: t({ id: 'audit.value.list.orders', defaultMessage: 'Orders' }),
  stock_value: t({
    id: 'audit.value.list.stockValue',
    defaultMessage: 'Stock value',
  }),
  partners: t({ id: 'audit.value.list.partners', defaultMessage: 'Partners' }),
  products: t({ id: 'audit.value.list.products', defaultMessage: 'Items' }),
  inventory: t({
    id: 'audit.value.list.inventory',
    defaultMessage: 'Inventory',
  }),
  'inventory-lots': t({
    id: 'audit.value.list.inventoryLots',
    defaultMessage: 'Inventory, by lot',
  }),
  recall: t({
    id: 'audit.value.list.recall',
    defaultMessage: 'A lot’s recall list',
  }),
  count_sheet: t({
    id: 'audit.value.list.countSheet',
    defaultMessage: 'A count sheet',
  }),
  movements: t({
    id: 'audit.value.list.movements',
    defaultMessage: 'Movements',
  }),
  reorder_points: t({
    id: 'audit.value.list.reorderPoints',
    defaultMessage: 'Reorder',
  }),
  supplier_returns: t({
    id: 'audit.value.list.supplierReturns',
    defaultMessage: 'Returns, To suppliers',
  }),
  audit: t({ id: 'audit.value.list.audit', defaultMessage: 'The audit log' }),
  'your-activity': t({
    id: 'audit.value.list.yourActivity',
    defaultMessage: 'Your activity',
  }),
};

/** export */
const EXPORT_WORDS: Record<'downloaded' | 'declined', Translatable> = {
  downloaded: t({
    id: 'audit.value.export.downloaded',
    defaultMessage: 'Downloaded',
  }),
  declined: t({
    id: 'audit.value.export.declined',
    defaultMessage: 'Not needed',
  }),
};

/**
 * emailSent: recorded only when an invitation's email did not go
 * (ADR-077), so it reads "Email not sent".
 */
const EMAIL_SENT_WORDS: Record<'false', Translatable> = {
  false: t({ id: 'audit.value.emailSent.false', defaultMessage: 'not sent' }),
};

/** gettingStarted */
const GETTINGSTARTED_WORDS: Record<string, Translatable> = {
  dismissed: t({
    id: 'audit.value.gettingStarted.dismissed',
    defaultMessage: 'Dismissed',
  }),
  shown: t({ id: 'audit.value.gettingStarted.shown', defaultMessage: 'Shown' }),
  'team step skipped': t({
    id: 'audit.value.gettingStarted.teamStepSkipped',
    defaultMessage: 'Team step skipped',
  }),
};

/** whatWeDo: free text, so only whether it was changed (ADR-018, ADR-091). */
const WHATWEDO_WORDS: Record<'changed' | 'cleared', Translatable> = {
  changed: t({ id: 'audit.value.whatWeDo.changed', defaultMessage: 'Changed' }),
  cleared: t({ id: 'audit.value.whatWeDo.cleared', defaultMessage: 'Cleared' }),
};

/** reset */
const RESET_WORDS: Record<NumberingReset, Translatable> = {
  never: t({ id: 'audit.value.reset.never', defaultMessage: 'Never' }),
  yearly: t({ id: 'audit.value.reset.yearly', defaultMessage: 'Each year' }),
  monthly: t({ id: 'audit.value.reset.monthly', defaultMessage: 'Each month' }),
  daily: t({ id: 'audit.value.reset.daily', defaultMessage: 'Each day' }),
};

/**
 * discontinued: Items' export's filter (ADR-092), and `true`, which the
 * Products export recorded for the discontinued alone before it.
 */
const DISCONTINUED_ONLY = t({
  id: 'audit.value.discontinued.only',
  defaultMessage: 'Discontinued only',
});
const DISCONTINUED_WORDS: Record<string, Translatable> = {
  only: DISCONTINUED_ONLY,
  true: DISCONTINUED_ONLY,
  include: t({
    id: 'audit.value.discontinued.include',
    defaultMessage: 'Discontinued included',
  }),
};

/** category: Items' export's filter on the items in none (ADR-092). */
const CATEGORY_WORDS: Record<string, Translatable> = {
  uncategorised: t({
    id: 'audit.value.category.uncategorised',
    defaultMessage: 'Uncategorised',
  }),
};

/**
 * kind and retired: Partners' export's filters, its Customers or Suppliers
 * and its Retired, each read after Only, "Only Customers", "Only Retired"
 * (ADR-026's amendment for #818, S3a). Retired is recorded only when on,
 * since the export reads no other value.
 */
const ONLY = t({ id: 'audit.field.only', defaultMessage: 'Only' });
const PARTNER_KIND_WORDS: Record<PartnerKind, Translatable> = {
  customer: t({
    id: 'audit.value.kind.customer',
    defaultMessage: 'Customers',
  }),
  supplier: t({
    id: 'audit.value.kind.supplier',
    defaultMessage: 'Suppliers',
  }),
};
const RETIRED_WORDS: Record<'true', Translatable> = {
  true: t({ id: 'audit.value.retired.true', defaultMessage: 'Retired' }),
};

/** A system role's name, which the roles table stores in English. */
export const ROLE_NAMES: Record<SystemRole, Translatable> = {
  Owner: t({ id: 'audit.value.role.owner', defaultMessage: 'Owner' }),
  Admin: t({ id: 'audit.value.role.admin', defaultMessage: 'Admin' }),
  Viewer: t({ id: 'audit.value.role.viewer', defaultMessage: 'Viewer' }),
};

/** What a reference reads as when it names nothing: an old row, or none. */
export const KIND_WORDS: Record<ReferenceKind, Translatable> = {
  order: t({ id: 'audit.kind.order', defaultMessage: 'an order' }),
  invoice: t({ id: 'audit.kind.invoice', defaultMessage: 'an invoice' }),
  tax_code: t({ id: 'audit.kind.taxCode', defaultMessage: 'a tax code' }),
  shipment: t({ id: 'audit.kind.shipment', defaultMessage: 'a shipment' }),
  pick_list: t({ id: 'audit.kind.pickList', defaultMessage: 'a pick list' }),
  order_return: t({ id: 'audit.kind.orderReturn', defaultMessage: 'a return' }),
  role: t({ id: 'audit.kind.role', defaultMessage: 'a role' }),
  location: t({ id: 'audit.kind.location', defaultMessage: 'a location' }),
  price_list: t({ id: 'audit.kind.priceList', defaultMessage: 'a price list' }),
  order_line: t({ id: 'audit.kind.orderLine', defaultMessage: 'an item' }),
  partner: t({ id: 'audit.kind.partner', defaultMessage: 'a partner' }),
  variant: t({ id: 'audit.kind.variant', defaultMessage: 'an item' }),
  product: t({ id: 'audit.kind.product', defaultMessage: 'an item' }),
  product_category: t({
    id: 'audit.kind.productCategory',
    defaultMessage: 'a category',
  }),
  lot: t({ id: 'audit.kind.lot', defaultMessage: 'a lot' }),
  lent_record: t({ id: 'audit.kind.lentRecord', defaultMessage: 'a record' }),
  person: t({ id: 'audit.kind.person', defaultMessage: 'one person' }),
  record: t({ id: 'audit.kind.record', defaultMessage: 'a record' }),
};

/** The few words the formatter says itself. */
export const WORDS = {
  yes: t({ id: 'audit.word.yes', defaultMessage: 'Yes' }),
  no: t({ id: 'audit.word.no', defaultMessage: 'No' }),
  noChanges: t({
    id: 'audit.word.noChanges',
    defaultMessage: 'Saved with no changes',
  }),
  logoReplaced: t({
    id: 'audit.word.logoReplaced',
    defaultMessage: 'replaced',
  }),
  logoRemoved: t({ id: 'audit.word.logoRemoved', defaultMessage: 'removed' }),
  imageAdded: t({
    id: 'audit.word.imageAdded',
    defaultMessage: 'an image added',
  }),
  imagesReordered: t({
    id: 'audit.word.imagesReordered',
    defaultMessage: 'the images reordered',
  }),
  detail: t({ id: 'audit.word.detail', defaultMessage: 'Detail' }),
  you: t({ id: 'audit.word.you', defaultMessage: 'you' }),
  typeRecord: t({ id: 'audit.word.typeRecord', defaultMessage: 'Record' }),
} as const;

/**
 * Every key a payload may hold: its name and how its value reads
 * (ADR-076). A key missing here reads as "Detail" and its value as text,
 * never as the code's own name. `@Audited({ fields })`, recordPrevious,
 * recordContext and AuditService.record take only these keys
 * (AuditField), so recording a new one without saying how it reads fails
 * to compile. The compiler does not see the keys inside an export's
 * filters, which are its list's query, or a row that deletion inserts into
 * the table directly; the audit-words e2e reads those in words.
 */
export const AUDIT_FIELDS = {
  reference: {
    name: t({ id: 'audit.field.reference', defaultMessage: 'Reference' }),
    read: 'text',
  },
  name: {
    name: t({ id: 'audit.field.name', defaultMessage: 'Name' }),
    read: 'text',
  },
  // A made role's line (ADR-080): set by an Owner for every holder to
  // read, not a note.
  description: {
    name: t({ id: 'audit.field.description', defaultMessage: 'What it’s for' }),
    read: 'text',
  },
  // What a role grants, each permission in its own words (ADR-080).
  permissions: {
    name: t({ id: 'audit.field.permissions', defaultMessage: 'Permissions' }),
    read: 'permission',
  },
  permissionsAdded: {
    name: t({
      id: 'audit.field.permissionsAdded',
      defaultMessage: 'Permissions added',
    }),
    read: 'permission',
  },
  permissionsRemoved: {
    name: t({
      id: 'audit.field.permissionsRemoved',
      defaultMessage: 'Permissions removed',
    }),
    read: 'permission',
  },
  // The address an invitation went to (ADR-077).
  email: {
    name: t({ id: 'audit.field.email', defaultMessage: 'Email address' }),
    read: 'text',
  },
  emailSent: {
    name: t({ id: 'audit.field.emailSent', defaultMessage: 'Email' }),
    read: { set: EMAIL_SENT_WORDS },
  },
  number: {
    name: t({ id: 'audit.field.number', defaultMessage: 'Number' }),
    read: 'text',
  },
  authority: {
    name: t({ id: 'audit.field.authority', defaultMessage: 'Authority' }),
    read: 'text',
  },
  line1: {
    name: t({ id: 'audit.field.line1', defaultMessage: 'Address line 1' }),
    read: 'text',
  },
  line2: {
    name: t({ id: 'audit.field.line2', defaultMessage: 'Address line 2' }),
    read: 'text',
  },
  city: {
    name: t({ id: 'audit.field.city', defaultMessage: 'City' }),
    read: 'text',
  },
  region: {
    name: t({ id: 'audit.field.region', defaultMessage: 'Province or state' }),
    read: 'text',
  },
  postalCode: {
    name: t({ id: 'audit.field.postalCode', defaultMessage: 'Postal code' }),
    read: 'text',
  },
  country: {
    name: t({ id: 'audit.field.country', defaultMessage: 'Country' }),
    read: 'country',
  },
  // A shipment's, as typed (ADR-097, S15a): a carrier's name and its
  // number, as an order's reference is kept, never a note.
  carrier: {
    name: t({ id: 'audit.field.carrier', defaultMessage: 'Carrier' }),
    read: 'text',
  },
  trackingNumber: {
    name: t({
      id: 'audit.field.trackingNumber',
      defaultMessage: 'Tracking number',
    }),
    read: 'text',
  },
  // Who collected a supplier return's goods, the name on the signed paper
  // (ADR-098, R3), as typed, as Picked by is.
  collectedBy: {
    name: t({ id: 'audit.field.collectedBy', defaultMessage: 'Collected by' }),
    read: 'text',
  },
  // What came back damaged on a lent record's take-back (ADR-099, E1),
  // each code and how many, beside Items.
  damaged: {
    name: t({ id: 'audit.field.damaged', defaultMessage: 'Damaged' }),
    read: 'text',
  },
  // What a lent record's close wrote off as lost, or handed out as a
  // sample (ADR-099, R5), each code and how many, beside Items; damaged
  // is the field above.
  lost: {
    name: t({ id: 'audit.field.lost', defaultMessage: 'Lost' }),
    read: 'text',
  },
  handedOut: {
    name: t({ id: 'audit.field.handedOut', defaultMessage: 'Handed out' }),
    read: 'text',
  },
  // How many of a code are still with a lent record's holder, put into
  // the start lot as the code's lot tracking starts (ADR-099, S2a).
  stillWithThem: {
    name: t({
      id: 'audit.field.stillWithThem',
      defaultMessage: 'Still with them',
    }),
    read: 'text',
  },
  // Who received goods lent, the name on the signed paper (ADR-099, E4),
  // as typed, as Picked by is.
  receivedBy: {
    name: t({ id: 'audit.field.receivedBy', defaultMessage: 'Received by' }),
    read: 'text',
  },
  taxRegistrationNumber: {
    name: t({
      id: 'audit.field.taxRegistrationNumber',
      defaultMessage: 'Tax number',
    }),
    read: 'text',
  },
  sku: {
    name: t({ id: 'audit.field.sku', defaultMessage: 'Code' }),
    read: 'text',
  },
  currency: {
    name: t({ id: 'audit.field.currency', defaultMessage: 'Currency' }),
    read: 'text',
  },
  baseCurrency: {
    name: t({
      id: 'audit.field.baseCurrency',
      defaultMessage: 'Base currency',
    }),
    read: 'text',
  },
  accentColor: {
    name: t({ id: 'audit.field.accentColor', defaultMessage: 'Accent colour' }),
    read: 'text',
  },
  total: {
    name: t({ id: 'audit.field.total', defaultMessage: 'Total' }),
    read: 'text',
  },
  rate: {
    name: t({ id: 'audit.field.rate', defaultMessage: 'Rate' }),
    read: 'text',
  },
  exchangeRate: {
    name: t({
      id: 'audit.field.exchangeRate',
      defaultMessage: 'Exchange rate',
    }),
    read: 'text',
  },
  unitPrice: {
    name: t({ id: 'audit.field.unitPrice', defaultMessage: 'Unit price' }),
    read: 'text',
  },
  quantity: {
    name: t({ id: 'audit.field.quantity', defaultMessage: 'Quantity' }),
    read: 'text',
  },
  quantityOrdered: {
    name: t({
      id: 'audit.field.quantityOrdered',
      defaultMessage: 'Quantity ordered',
    }),
    read: 'text',
  },
  components: {
    name: t({ id: 'audit.field.components', defaultMessage: 'Tax components' }),
    read: 'text',
  },
  rows: {
    name: t({ id: 'audit.field.rows', defaultMessage: 'Rows' }),
    read: 'text',
  },
  tables: {
    name: t({ id: 'audit.field.tables', defaultMessage: 'Tables' }),
    read: 'text',
  },
  files: {
    name: t({ id: 'audit.field.files', defaultMessage: 'Files' }),
    read: 'text',
  },
  documents: {
    name: t({ id: 'audit.field.documents', defaultMessage: 'Documents' }),
    read: 'text',
  },
  expectedAt: {
    name: t({ id: 'audit.field.expectedAt', defaultMessage: 'Expected' }),
    read: 'day',
  },
  // A borrowed record's day to give back (ADR-099, R7).
  giveBackBy: {
    name: t({ id: 'audit.field.giveBackBy', defaultMessage: 'Give back by' }),
    read: 'day',
  },
  // The day the owner of borrowed goods lost or damaged here was told
  // (ADR-099, R7, E6).
  ownerToldOn: {
    name: t({
      id: 'audit.field.ownerToldOn',
      defaultMessage: 'Owner told on',
    }),
    read: 'day',
  },
  // A lent record's day expected back (ADR-099, R6).
  expectedBack: {
    name: t({
      id: 'audit.field.expectedBack',
      defaultMessage: 'Expected back',
    }),
    read: 'day',
  },
  // Why goods are lent (ADR-099, R2), or borrowed (R7): the two sets'
  // codes apart but Other, which both say alike.
  purpose: {
    name: t({ id: 'audit.field.purpose', defaultMessage: 'Why' }),
    read: { set: { ...LENT_PURPOSE_WORDS, ...BORROWED_PURPOSE_WORDS } },
  },
  // A lent record's kind, a loan or a consignment record (ADR-099,
  // amended): a consignment record's raise, change, cancel and Report sold
  // carry it, since a series' prefix may change.
  recordKind: {
    name: t({ id: 'audit.field.recordKind', defaultMessage: 'Kind' }),
    read: { set: LENT_RECORD_KIND_WORDS },
  },
  // The partner's own number for its report, on Report sold, as typed:
  // kept as an order's reference is (CS37b), one name for a store's and
  // a loan holder's, Report no. (second review 2-9; words Ⓕ).
  reportNumber: {
    name: t({
      id: 'audit.field.reportNumber',
      defaultMessage: 'Report no.',
    }),
    read: 'text',
  },
  // The last day a store's report covers, on Report sold (ADR-099,
  // amended, CE1).
  soldThrough: {
    name: t({ id: 'audit.field.soldThrough', defaultMessage: 'Sales up to' }),
    read: 'day',
  },
  // The holder's own number for a lent record, a repair shop's ticket.
  theirReference: {
    name: t({
      id: 'audit.field.theirReference',
      defaultMessage: 'Their reference',
    }),
    read: 'text',
  },
  expiresAt: {
    name: t({ id: 'audit.field.expiresAt', defaultMessage: 'Expires' }),
    read: 'day',
  },
  // A lot's expiry, its kind beside its day, and its codes, from and to,
  // as Edit lot details changed them (ADR-094, #687): codes, not notes.
  expiry: {
    name: t({ id: 'audit.field.expiry', defaultMessage: 'Expires' }),
    read: { set: LOT_EXPIRY_WORDS },
  },
  lotCode: {
    name: t({ id: 'audit.field.lotCode', defaultMessage: 'Lot code' }),
    read: 'text',
  },
  supplierLot: {
    name: t({
      id: 'audit.field.supplierLot',
      defaultMessage: 'Supplier’s lot',
    }),
    read: 'text',
  },
  dueDate: {
    name: t({ id: 'audit.field.dueDate', defaultMessage: 'Due date' }),
    read: 'day',
  },
  invoiceDate: {
    name: t({ id: 'audit.field.invoiceDate', defaultMessage: 'Invoice date' }),
    read: 'day',
  },
  creditDate: {
    name: t({ id: 'audit.field.creditDate', defaultMessage: 'Credit date' }),
    read: 'day',
  },
  rateDate: {
    name: t({ id: 'audit.field.rateDate', defaultMessage: 'Rate date' }),
    read: 'day',
  },
  issuedAt: {
    name: t({ id: 'audit.field.issuedAt', defaultMessage: 'Issued' }),
    read: 'day',
  },
  from: {
    name: t({ id: 'audit.field.from', defaultMessage: 'From' }),
    read: 'day',
  },
  to: {
    name: t({ id: 'audit.field.to', defaultMessage: 'To' }),
    read: 'day',
  },
  until: {
    name: t({ id: 'audit.field.until', defaultMessage: 'To' }),
    read: 'dayAfter',
  },
  deletionScheduledAt: {
    name: t({
      id: 'audit.field.deletionScheduledAt',
      defaultMessage: 'Deleted after',
    }),
    read: 'day',
  },
  isActive: {
    name: t({ id: 'audit.field.isActive', defaultMessage: 'In use' }),
    read: 'boolean',
  },
  // A partner's two marks, set or cleared (ADR-026's amendment for #818).
  isCustomer: {
    name: t({ id: 'audit.field.isCustomer', defaultMessage: 'Customer' }),
    read: 'boolean',
  },
  isSupplier: {
    name: t({ id: 'audit.field.isSupplier', defaultMessage: 'Supplier' }),
    read: 'boolean',
  },
  // Partners' export's two filters, each after Only (S3a).
  kind: { name: ONLY, read: { set: PARTNER_KIND_WORDS } },
  retired: { name: ONLY, read: { set: RETIRED_WORDS } },
  // An item's type, from and to, and Items' export's filter (ADR-092).
  type: {
    name: t({ id: 'audit.field.type', defaultMessage: 'Type' }),
    read: { set: PRODUCT_TYPE_WORDS },
  },
  discontinued: {
    name: t({ id: 'audit.field.discontinued', defaultMessage: 'Discontinued' }),
    read: { set: DISCONTINUED_WORDS },
  },
  category: {
    name: t({ id: 'audit.field.category', defaultMessage: 'Category' }),
    read: { set: CATEGORY_WORDS },
  },
  expectsGoods: {
    name: t({
      id: 'audit.field.expectsGoods',
      defaultMessage: 'Goods to come back',
    }),
    read: 'boolean',
  },
  licenceRequired: {
    name: t({
      id: 'audit.field.licenceRequired',
      defaultMessage: 'Licence required',
    }),
    read: 'boolean',
  },
  shipNeedsPickList: {
    name: t({
      id: 'audit.field.shipNeedsPickList',
      defaultMessage: 'Ship needs a pick list',
    }),
    read: 'boolean',
  },
  shipNeedsSecondCheck: {
    name: t({
      id: 'audit.field.shipNeedsSecondCheck',
      defaultMessage: 'A second person checks each shipment',
    }),
    read: 'boolean',
  },
  shipBackNeedsSupplierReturnNumber: {
    name: t({
      id: 'audit.field.shipBackNeedsSupplierReturnNumber',
      defaultMessage: 'Ship back needs the supplier’s return number',
    }),
    read: 'boolean',
  },
  countSheetNeedsSecondPerson: {
    name: t({
      id: 'audit.field.countSheetNeedsSecondPerson',
      defaultMessage:
        'A count sheet is submitted by someone who did not count it',
    }),
    read: 'boolean',
  },
  countSheetTolerancePercent: {
    name: t({
      id: 'audit.field.countSheetTolerancePercent',
      defaultMessage: 'Count sheet tolerance (%)',
    }),
    read: 'text',
  },
  // A shipment beside the pick list it followed (ADR-097, R15).
  asPrinted: {
    name: t({ id: 'audit.field.asPrinted', defaultMessage: 'As printed' }),
    read: 'boolean',
  },
  differsReasonGiven: {
    name: t({
      id: 'audit.field.differsReasonGiven',
      defaultMessage: 'Reason given',
    }),
    read: 'boolean',
  },
  // How many of a shipment's lots had fewer days left than its customer
  // needs, on the day it left (ADR-097, A8, S37a).
  shortDatedLots: {
    name: t({
      id: 'audit.field.shortDatedLots',
      defaultMessage: 'Lots with fewer days left than the customer needs',
    }),
    read: 'text',
  },
  logoOnDocuments: {
    name: t({
      id: 'audit.field.logoOnDocuments',
      defaultMessage: 'Logo on documents',
    }),
    read: 'boolean',
  },
  documentsInDateOrder: {
    name: t({
      id: 'audit.field.documentsInDateOrder',
      defaultMessage: 'Documents in date order',
    }),
    read: 'boolean',
  },
  licenceOverridden: {
    name: t({
      id: 'audit.field.licenceOverridden',
      defaultMessage: 'Licence overridden',
    }),
    read: 'boolean',
  },
  reopened: {
    name: t({ id: 'audit.field.reopened', defaultMessage: 'Reopened' }),
    read: 'boolean',
  },
  // A supplier return closed at Ship back, every line wanting Nothing
  // (ADR-098, R5).
  closed: {
    name: t({ id: 'audit.field.closed', defaultMessage: 'Closed' }),
    read: 'boolean',
  },
  // A closed purchase reopened at a ship back with a line to be replaced
  // (ADR-098, R6), on the return's row in the purchase's History.
  purchaseReopened: {
    name: t({
      id: 'audit.field.purchaseReopened',
      defaultMessage: 'Purchase reopened',
    }),
    read: 'boolean',
  },
  withAccount: {
    name: t({
      id: 'audit.field.withAccount',
      defaultMessage: 'Account deleted too',
    }),
    read: 'boolean',
  },
  documentLanguage: {
    name: t({
      id: 'audit.field.documentLanguage',
      defaultMessage: 'Document language',
    }),
    read: 'language',
  },
  documentSecondLanguage: {
    name: t({
      id: 'audit.field.documentSecondLanguage',
      defaultMessage: 'Second document language',
    }),
    read: 'language',
  },
  // A customer's, in days (ADR-097, 2a): a number as typed.
  minDaysLeft: {
    name: t({
      id: 'audit.field.minDaysLeft',
      defaultMessage: 'Days left needed on a lot',
    }),
    read: 'text',
  },
  requiredNameLanguages: {
    name: t({
      id: 'audit.field.requiredNameLanguages',
      defaultMessage: 'Names required in',
    }),
    read: 'language',
  },
  productNameLanguage: {
    name: t({
      id: 'audit.field.productNameLanguage',
      defaultMessage: 'Items named in',
    }),
    read: 'language',
  },
  // What choosing the items' language did (ADR-054, amended for #531).
  // On an item's own History, the cause of its new name, so it never reads
  // as an edit made on the item.
  renamedByItemsLanguage: {
    name: t({
      id: 'audit.field.renamedByItemsLanguage',
      defaultMessage: 'Renamed by choosing the items’ language',
    }),
    read: 'language',
  },
  copiesRemoved: {
    name: t({
      id: 'audit.field.copiesRemoved',
      defaultMessage: 'Copies removed',
    }),
    read: 'text',
  },
  namesRemoved: {
    name: t({
      id: 'audit.field.namesRemoved',
      defaultMessage: 'Names removed',
    }),
    read: 'text',
  },
  renamed: {
    name: t({ id: 'audit.field.renamed', defaultMessage: 'Renamed' }),
    read: 'text',
  },
  timeZone: {
    name: t({ id: 'audit.field.timeZone', defaultMessage: 'Time zone' }),
    read: 'timeZone',
  },
  expiryWarningDays: {
    name: t({
      id: 'audit.field.expiryWarningDays',
      defaultMessage: 'Expiry warning, days',
    }),
    read: 'text',
  },
  expiryCriticalDays: {
    name: t({
      id: 'audit.field.expiryCriticalDays',
      defaultMessage: 'Expiry critical, days',
    }),
    read: 'text',
  },
  idleSignOutMinutes: {
    name: t({
      id: 'audit.field.idleSignOutMinutes',
      defaultMessage: 'Idle sign-out, minutes',
    }),
    read: 'text',
  },
  status: {
    name: t({ id: 'audit.field.status', defaultMessage: 'Status' }),
    read: { set: STATUS_WORDS },
  },
  direction: {
    name: t({ id: 'audit.field.direction', defaultMessage: 'Direction' }),
    read: { set: DIRECTION_WORDS },
  },
  resolution: {
    name: t({ id: 'audit.field.resolution', defaultMessage: 'Resolution' }),
    read: { set: RESOLUTION_WORDS },
  },
  licenceNotInForcePolicy: {
    name: t({
      id: 'audit.field.licenceNotInForcePolicy',
      defaultMessage: 'Licence not yet in force',
    }),
    read: { set: POLICY_WORDS },
  },
  licenceExpiredPolicy: {
    name: t({
      id: 'audit.field.licenceExpiredPolicy',
      defaultMessage: 'Licence expired',
    }),
    read: { set: POLICY_WORDS },
  },
  idleSignOutScope: {
    name: t({
      id: 'audit.field.idleSignOutScope',
      defaultMessage: 'Idle sign-out applies to',
    }),
    read: { set: SCOPE_WORDS },
  },
  rail: {
    name: t({ id: 'audit.field.rail', defaultMessage: 'Side rail' }),
    read: { set: RAIL_WORDS },
  },
  paperSize: {
    name: t({ id: 'audit.field.paperSize', defaultMessage: 'Paper size' }),
    read: { set: PAPER_WORDS },
  },
  reason: {
    name: t({ id: 'audit.field.reason', defaultMessage: 'Reason' }),
    // Movements' own words, as its export names them (136a); a supplier
    // return's line's, as its paper prints them (ADR-098, A4). The two
    // sets share no code.
    read: {
      set: { ...MOVEMENT_REASON_WORDS, ...SUPPLIER_RETURN_REASON_WORDS },
    },
  },
  // Which lot change a move was, read as its action in place of its
  // reason, "Reason: Moved to another lot", as its row on Movements reads
  // (ADR-094, U1; audit-words.ts).
  lotChange: {
    name: t({ id: 'audit.field.lotChange', defaultMessage: 'Reason' }),
    read: { set: LOT_CHANGE_WORDS },
  },
  source: {
    name: t({ id: 'audit.field.source', defaultMessage: 'Bought or made' }),
    read: { set: SOURCE_WORDS },
  },
  reorderPoint: {
    name: t({
      id: 'audit.field.reorderPoint',
      defaultMessage: 'Reorder point',
    }),
    read: 'text',
  },
  rule: {
    name: t({ id: 'audit.field.rule', defaultMessage: 'How much to order' }),
    read: { set: RULE_WORDS },
  },
  fixedQuantity: {
    name: t({
      id: 'audit.field.fixedQuantity',
      defaultMessage: 'Fixed quantity',
    }),
    read: 'text',
  },
  maximumQuantity: {
    name: t({ id: 'audit.field.maximumQuantity', defaultMessage: 'Maximum' }),
    read: 'text',
  },
  list: {
    name: t({ id: 'audit.field.list', defaultMessage: 'List' }),
    read: { set: LIST_WORDS },
  },
  export: {
    name: t({ id: 'audit.field.export', defaultMessage: 'Copy of everything' }),
    read: { set: EXPORT_WORDS },
  },
  gettingStarted: {
    name: t({
      id: 'audit.field.gettingStarted',
      defaultMessage: 'Getting started',
    }),
    read: { set: GETTINGSTARTED_WORDS },
  },
  // What we do (ADR-091): never its words, which stay out of the log.
  whatWeDo: {
    name: t({ id: 'audit.field.whatWeDo', defaultMessage: 'What we do' }),
    read: { set: WHATWEDO_WORDS },
  },
  reset: {
    name: t({ id: 'audit.field.reset', defaultMessage: 'Restarts' }),
    read: { set: RESET_WORDS },
  },
  licenceStatus: {
    name: t({
      id: 'audit.field.licenceStatus',
      defaultMessage: 'Licence status',
    }),
    read: 'text',
  },
  licence: {
    name: t({ id: 'audit.field.licence', defaultMessage: 'Licence' }),
    read: 'text',
  },
  prefix: {
    name: t({ id: 'audit.field.prefix', defaultMessage: 'Prefix' }),
    read: 'text',
  },
  digits: {
    name: t({ id: 'audit.field.digits', defaultMessage: 'Digits' }),
    read: 'text',
  },
  width: {
    name: t({ id: 'audit.field.width', defaultMessage: 'Digits' }),
    read: 'text',
  },
  next: {
    name: t({ id: 'audit.field.next', defaultMessage: 'Next number' }),
    read: 'text',
  },
  logoFileId: {
    name: t({ id: 'audit.field.logoFileId', defaultMessage: 'Logo' }),
    read: { file: null },
  },
  squareLogoFileId: {
    name: t({
      id: 'audit.field.squareLogoFileId',
      defaultMessage: 'Square logo',
    }),
    read: { file: null },
  },
  fileId: {
    name: t({ id: 'audit.field.fileId', defaultMessage: 'Images' }),
    read: { file: WORDS.imageAdded },
  },
  fileIds: {
    name: t({ id: 'audit.field.fileIds', defaultMessage: 'Images' }),
    read: { file: WORDS.imagesReordered },
  },
  items: {
    name: t({ id: 'audit.field.items', defaultMessage: 'Items' }),
    read: 'text',
  },
  names: {
    name: t({ id: 'audit.field.names', defaultMessage: 'Names' }),
    read: 'text',
  },
  invoice: {
    name: t({ id: 'audit.field.invoice', defaultMessage: 'Invoice' }),
    read: 'text',
  },
  creditNote: {
    name: t({ id: 'audit.field.creditNote', defaultMessage: 'Credit note' }),
    read: 'text',
  },
  returnAuthorization: {
    name: t({
      id: 'audit.field.returnAuthorization',
      defaultMessage: 'Return',
    }),
    read: 'text',
  },
  saleOrder: {
    name: t({ id: 'audit.field.saleOrder', defaultMessage: 'Sale orders' }),
    read: 'text',
  },
  purchaseOrder: {
    name: t({
      id: 'audit.field.purchaseOrder',
      defaultMessage: 'Purchase orders',
    }),
    read: 'text',
  },
  // The lot series' settings in a numbering change (ADR-094).
  lot: {
    name: t({ id: 'audit.field.lot', defaultMessage: 'Lot codes' }),
    read: 'text',
  },
  // The supplier return series' settings in a numbering change (ADR-098).
  supplierReturn: {
    name: t({
      id: 'audit.field.supplierReturn',
      defaultMessage: 'Supplier returns',
    }),
    read: 'text',
  },
  // The lent and borrowed series' settings in a numbering change (ADR-099).
  lentRecord: {
    name: t({ id: 'audit.field.lentRecord', defaultMessage: 'Lent records' }),
    read: 'text',
  },
  borrowedRecord: {
    name: t({
      id: 'audit.field.borrowedRecord',
      defaultMessage: 'Borrowed records',
    }),
    read: 'text',
  },
  // The consignment series' settings (ADR-099, amended).
  consignmentRecord: {
    name: t({
      id: 'audit.field.consignmentRecord',
      defaultMessage: 'Consignment records',
    }),
    read: 'text',
  },
  // The count sheet series' settings (ADR-101).
  countSheet: {
    name: t({
      id: 'audit.field.countSheet',
      defaultMessage: 'Count sheets',
    }),
    read: 'text',
  },
  // The supplier's own number for a return to them (ADR-098).
  supplierReturnNumber: {
    name: t({
      id: 'audit.field.supplierReturnNumber',
      defaultMessage: 'Supplier’s return number',
    }),
    read: 'text',
  },
  filters: {
    name: t({ id: 'audit.field.filters', defaultMessage: 'Filters' }),
    read: 'text',
  },
  lines: {
    name: t({ id: 'audit.field.lines', defaultMessage: 'Lines' }),
    read: 'text',
  },
  // How many of a count sheet's lines were counted (ADR-101, R5).
  linesCounted: {
    name: t({
      id: 'audit.field.linesCounted',
      defaultMessage: 'Lines counted',
    }),
    read: 'text',
  },
  // How many a count sheet's Submit wrote (ADR-101, R6).
  corrections: {
    name: t({ id: 'audit.field.corrections', defaultMessage: 'Corrections' }),
    read: 'text',
  },
  // A supplier's answer (ADR-098, R5): each line's, by its code, and how
  // each credit came, one a currency, its amount before tax.
  answers: {
    name: t({ id: 'audit.field.answers', defaultMessage: 'Answers' }),
    read: 'text',
  },
  answer: {
    name: t({ id: 'audit.field.answer', defaultMessage: 'Answer' }),
    read: { set: ANSWER_WORDS },
  },
  // What a supplier return's line asks (ADR-098, R1), in the answer's words.
  answerWanted: {
    name: t({
      id: 'audit.field.answerWanted',
      defaultMessage: 'Answer wanted',
    }),
    read: { set: ANSWER_WORDS },
  },
  credits: {
    name: t({ id: 'audit.field.credits', defaultMessage: 'Credits' }),
    read: 'text',
  },
  creditKind: {
    name: t({ id: 'audit.field.creditKind', defaultMessage: 'How it came' }),
    read: { set: CREDIT_KIND_WORDS },
  },
  amount: {
    name: t({ id: 'audit.field.amount', defaultMessage: 'Amount' }),
    read: 'text',
  },
  // How many ways a shipment differs from its pick list (ADR-097, R15).
  differences: {
    name: t({ id: 'audit.field.differences', defaultMessage: 'Differences' }),
    read: 'text',
  },
  // The names signed on a shipment's pick list, as typed (ADR-097, R16).
  pickedBy: {
    name: t({ id: 'audit.field.pickedBy', defaultMessage: 'Picked by' }),
    read: 'text',
  },
  checkedBy: {
    name: t({ id: 'audit.field.checkedBy', defaultMessage: 'Checked by' }),
    read: 'text',
  },
  search: {
    name: t({ id: 'audit.field.search', defaultMessage: 'Search' }),
    read: 'text',
  },
  action: {
    name: t({ id: 'audit.field.action', defaultMessage: 'Action' }),
    read: 'action',
  },
  orderId: {
    name: t({ id: 'audit.field.orderId', defaultMessage: 'Order' }),
    read: 'reference',
  },
  order: {
    name: t({ id: 'audit.field.order', defaultMessage: 'Replacement order' }),
    read: 'reference',
  },
  invoiceId: {
    name: t({ id: 'audit.field.invoiceId', defaultMessage: 'Invoice' }),
    read: 'reference',
  },
  // The consignment record a sale was reported from (ADR-099, amended,
  // CS9a): on the sale's rows Report sold writes, and its void's.
  lentRecordId: {
    name: t({
      id: 'audit.field.lentRecordId',
      defaultMessage: 'Reported from',
    }),
    read: 'reference',
  },
  taxCodeId: {
    name: t({ id: 'audit.field.taxCodeId', defaultMessage: 'Tax code' }),
    read: 'reference',
  },
  shipmentId: {
    name: t({ id: 'audit.field.shipmentId', defaultMessage: 'Shipment' }),
    read: 'reference',
  },
  // The pick list a shipment followed, by its print's number (R15).
  pickListId: {
    name: t({ id: 'audit.field.pickListId', defaultMessage: 'Pick list' }),
    read: 'reference',
  },
  returnId: {
    name: t({ id: 'audit.field.returnId', defaultMessage: 'Return received' }),
    read: 'reference',
  },
  roleId: {
    name: t({ id: 'audit.field.roleId', defaultMessage: 'Role' }),
    read: 'reference',
  },
  // A member's roles, or an invitation's (ADR-080).
  roleIds: {
    name: t({ id: 'audit.field.roleIds', defaultMessage: 'Roles' }),
    read: 'reference',
  },
  deliverToId: {
    name: t({ id: 'audit.field.deliverToId', defaultMessage: 'Deliver to' }),
    read: 'reference',
  },
  sendBackToId: {
    name: t({ id: 'audit.field.sendBackToId', defaultMessage: 'Send back to' }),
    read: 'reference',
  },
  defaultSalePriceListId: {
    name: t({
      id: 'audit.field.defaultSalePriceListId',
      defaultMessage: 'Default price list',
    }),
    read: 'reference',
  },
  lineId: {
    name: t({ id: 'audit.field.lineId', defaultMessage: 'Item' }),
    read: 'reference',
  },
  partnerId: {
    name: t({ id: 'audit.field.partnerId', defaultMessage: 'Partner' }),
    read: 'reference',
  },
  locationId: {
    name: t({ id: 'audit.field.locationId', defaultMessage: 'Location' }),
    read: 'reference',
  },
  variantId: {
    name: t({ id: 'audit.field.variantId', defaultMessage: 'Item' }),
    read: 'reference',
  },
  productId: {
    name: t({ id: 'audit.field.productId', defaultMessage: 'Item' }),
    read: 'reference',
  },
  categoryId: {
    name: t({ id: 'audit.field.categoryId', defaultMessage: 'Category' }),
    read: 'reference',
  },
  parentId: {
    name: t({ id: 'audit.field.parentId', defaultMessage: 'Under' }),
    read: 'reference',
  },
  lotId: {
    name: t({ id: 'audit.field.lotId', defaultMessage: 'Lot' }),
    read: 'reference',
  },
  // The lot a move between lots put the stock into, after the lot it
  // left (ADR-094, U1).
  toLotId: {
    name: t({ id: 'audit.field.toLotId', defaultMessage: 'To lot' }),
    read: 'reference',
  },
  // The lot a lent record's line asks for, from a lot's page (ADR-099,
  // S18a).
  askedLotId: {
    name: t({ id: 'audit.field.askedLotId', defaultMessage: 'Lot asked for' }),
    read: 'reference',
  },
  // The lots a consignment record handed over under its store's minimum
  // days left, beside the days kept (ADR-099, amended, CS29a).
  lotsUnderMinimum: {
    name: t({
      id: 'audit.field.lotsUnderMinimum',
      defaultMessage: 'Lots under the store’s days left',
    }),
    read: 'reference',
  },
  // The place a lent record asks its goods to leave from, where Lend…
  // was opened (ADR-099, S30a).
  askedLocationId: {
    name: t({
      id: 'audit.field.askedLocationId',
      defaultMessage: 'Place asked for',
    }),
    read: 'reference',
  },
  actorId: {
    name: t({ id: 'audit.field.actorId', defaultMessage: 'Person' }),
    read: 'reference',
  },
  resourceId: {
    name: t({ id: 'audit.field.resourceId', defaultMessage: 'Record' }),
    read: 'reference',
  },
} satisfies Record<string, FieldSpec>;

/** A key a payload may hold: one AUDIT_FIELDS declares. */
export type AuditField = keyof typeof AUDIT_FIELDS;

/** A key's declaration, or undefined for one retired from old rows. */
export function fieldOf(key: string): FieldSpec | undefined {
  return (AUDIT_FIELDS as Record<string, FieldSpec>)[key];
}
