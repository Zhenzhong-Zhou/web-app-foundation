import type {
  AuditLink,
  Bom,
  BorrowedRecordSummary,
  ClosePileDto,
  CostsControllerStockValuationV1Data,
  CountSheetLine,
  CountSheetListEntry,
  HomeCard,
  HomeResponse,
  Invitation,
  InvoiceSummary,
  LentRecordSummary,
  LookupResponse,
  Lot,
  LotCostEntry,
  MovementDocument,
  NumberingSeries,
  OrderSummary,
  OrganizationProfile,
  PartnersControllerListV1Data,
  PriceList,
  ProductNameChoiceDto,
  ProductsControllerListV1Data,
  ProductSummary,
  RegistrationSetting,
  ReorderPointRow,
  ReturnAuthorizationLine,
  ReturnAuthorizationSummary,
  RunDetail,
  StockControllerListMovementsV1Data,
  StockGroupedControllerByCodeV1Data,
  StockGroupedControllerByLotV1Data,
  StoredFile,
  SupplierReturnCredit,
  SupplierReturnDetail,
  SupplierReturnLine,
  TakeBackPileDto,
} from '../api/types.gen';

/**
 * Names for the unions screens switch on, read from the types generated
 * out of the server's OpenAPI document (ADR-068). Never copies: each is
 * a field of a generated type, so a status the server adds reaches every
 * switch over it at compile time. The generated types themselves are
 * imported from ../api/types.gen directly.
 */

/**
 * A calendar day, YYYY-MM-DD, as the API sends and takes it (ADR-052): an
 * expiry, an expected delivery, a licence's dates. Not a moment, so never
 * read in the browser's time zone; formatDay shows one. A date input's value
 * is already this shape, so a form sends it as typed.
 */
export type CalendarDay = string;

export type BomStatus = Bom['status'];

/** A lot's expiry: a date, not known yet, or none (ADR-094, R8). */
export type ExpiryKind = Lot['expiry'];

/**
 * Where an invitation's link stands (ADR-077): emailed or copied and live,
 * an email that did not go, or ended and not accepted.
 */
export type InvitationLinkStatus = Invitation['link']['status'];

export type GettingStartedStep = keyof HomeResponse['gettingStarted']['steps'];

/** Home's cards (ADR-058), in the order of a working day. */
export type HomeKind = HomeCard['kind'];

export type InvoiceStatus = InvoiceSummary['status'];

/** What a run, and a lot's source, record of the licence at release. */
export type LicenceAtReleaseFields = Pick<
  RunDetail,
  | 'licenceId'
  | 'licenceNumber'
  | 'licenceAuthority'
  | 'licenceStatusAtRelease'
  | 'licenceOverriddenByName'
  | 'licenceOverrideReason'
>;

/** What release does with a licence in a given state (ADR-050). */
export type LicencePolicy = OrganizationProfile['licenceExpiredPolicy'];

/** A licence's state when a run was released (ADR-050). */
export type LicenceStatusAtRelease = NonNullable<
  RunDetail['licenceStatusAtRelease']
>;

/** Kinds of record the top bar's lookup finds (ADR-056). */
export type LookupKind = LookupResponse['groups'][number]['kind'];

/** Which page a movement's document opens (55a), on Movements. */
export type MovementDocumentKind = MovementDocument['kind'];

/**
 * Why stock moved, as Movements' Reason filter takes it (ADR-023): every
 * reason the server records, so one it adds, as a ship back to a
 * supplier was (ADR-098), reaches the filter's words at compile time.
 */
export type MovementReason = NonNullable<
  NonNullable<StockControllerListMovementsV1Data['query']>['reason']
>;

export type OrderDirection = OrderSummary['direction'];

/** The organization's two logos (ADR-060, amended), a Branding row each. */
export type OrganizationLogoKind = Extract<
  StoredFile['kind'],
  'logo' | 'square_logo'
>;

/**
 * What a partner counts as (ADR-026, amended for #818): a customer or a
 * supplier, by its mark, its orders or its runs, as the server works it
 * out. Partners' filter, and whom a partner picker puts first.
 */
export type PartnerKind = NonNullable<
  NonNullable<PartnersControllerListV1Data['query']>['kind']
>;

/** The paper every document is drawn on (ADR-071); null is automatic. */
export type PaperSize = NonNullable<OrganizationProfile['paperSize']>;

/**
 * One lifecycle for both directions (ADR-041): `fulfilled` reads as
 * "Received" on a purchase and "Shipped" on a sale.
 */
export type OrderStatus = OrderSummary['status'];

/**
 * How much of a confirmed order has come or gone (#605): read from its
 * lines by the server, beside the status a person decides (ADR-027).
 */
export type OrderFulfillment = NonNullable<OrderSummary['fulfillment']>;

/**
 * The name kept on a row of the list that choosing the items' language
 * shows (ADR-054, amended for #531): the item's own, or the one kept in
 * that language, which becomes the own.
 */
export type NameKeep = NonNullable<ProductNameChoiceDto['keep']>;

/** What an item is for (ADR-023): one of the six types (ADR-092). */
export type ProductType = ProductSummary['type'];

/** What Items' list asks GET /products for (ADR-092). */
type ItemListQuery = NonNullable<ProductsControllerListV1Data['query']>;

/** What Items' list sorts by (ADR-092). */
export type ItemSort = NonNullable<ItemListQuery['sort']>;

/**
 * Which discontinued items Items shows (ADR-092): them alone, or them
 * beside the rest; '' hides them, the list's default.
 */
export type DiscontinuedShown = NonNullable<ItemListQuery['discontinued']> | '';

/** What Inventory's row per code sorts by (ADR-057, amended by ADR-093). */
export type StockCodeSort = NonNullable<
  NonNullable<StockGroupedControllerByCodeV1Data['query']>['sort']
>;

/** What the Lot view sorts by (ADR-093; Bob's third message, 7). */
export type StockLotSort = NonNullable<
  NonNullable<StockGroupedControllerByLotV1Data['query']>['sort']
>;

/** Which side of a sale a list prices (ADR-049). */
export type PriceListDirection = PriceList['direction'];

/**
 * Where an item stands against its reorder point (ADR-085): out at zero
 * or less, low below the point, enough, or discontinued and never low.
 */
export type ReorderStatus = ReorderPointRow['status'];

/** Whether a reorder point's item is bought or made (ADR-085). */
export type ReorderSource = ReorderPointRow['source'];

/** How much a reorder point suggests ordering (ADR-085). */
export type ReorderRule = ReorderPointRow['rule'];

export type ReturnAuthorizationStatus = ReturnAuthorizationSummary['status'];

export type ReturnResolution = ReturnAuthorizationLine['resolution'];

export type RunStatus = RunDetail['status'];

/** A supplier return's four statuses (ADR-098): open, sent, closed, cancelled. */
export type SupplierReturnStatus = SupplierReturnDetail['status'];

/**
 * A lent record's four statuses (ADR-099, R2): to hand over, lent, closed,
 * cancelled; Partly back is Lent with something back, worked out.
 */
export type LentRecordStatus = LentRecordSummary['status'];

/**
 * Why goods are lent: the fixed four (ADR-099, A7). A consignment record
 * has none (ADR-099, amended), so a record's own may be null.
 */
export type LentPurpose = NonNullable<LentRecordSummary['purpose']>;

/** A lent record's two kinds (ADR-099, amended): a loan, or a consignment. */
export type LentRecordKind = LentRecordSummary['kind'];

/** How goods taken back are (ADR-099, R4, E1): good, or damaged. */
export type TakeBackCondition = TakeBackPileDto['condition'];

/** What became of goods that will not come back (ADR-099, R5). */
export type CloseOutcome = ClosePileDto['outcome'];

/** A borrowed record's two statuses (ADR-099, R7): borrowed, closed. */
export type BorrowedRecordStatus = BorrowedRecordSummary['status'];

/** A count sheet's four statuses (ADR-101). */
export type CountSheetStatus = CountSheetListEntry['status'];

/** How a count sheet's counted line came out, against its book (ADR-101). */
export type CountSheetResult = NonNullable<CountSheetLine['result']>;

/** Why another party's goods are here: the fixed four (ADR-099, E12). */
export type BorrowedPurpose = BorrowedRecordSummary['purpose'];

/** Why a supplier return's line goes back: the fixed six (ADR-098, A4). */
export type SupplierReturnReason = SupplierReturnLine['reason'];

/** What a line asks of the supplier, and what they answered (R5). */
export type SupplierReturnAnswer = SupplierReturnLine['answerWanted'];

/** How a supplier's credit came (R5, 13a): a credit note, a refund, off their invoice. */
export type SupplierCreditKind = SupplierReturnCredit['kind'];

export type ValuationKind = LotCostEntry['kind'];

/**
 * What Stock value's pools sort by (ADR-094's amendment, R6): the item,
 * or the value, `value` the smallest first and `-value` the largest.
 */
export type ValuationSort = NonNullable<
  NonNullable<CostsControllerStockValuationV1Data['query']>['sort']
>;

/** When a numbering series starts again from 1 (ADR-073). */
export type NumberingReset = NumberingSeries['reset'];

/** The kinds of record an audit entry's reference links to (ADR-076). */
export type AuditLinkKind = AuditLink['kind'];

/** Who may create an organization here (ADR-078): anyone, or by invitation. */
export type Registration = RegistrationSetting['registration'];
