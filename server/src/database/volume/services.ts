import type { INestApplicationContext } from '@nestjs/common';

import { OrganizationsService } from '../../core/organizations/organizations.service';
import { BomsService } from '../../modules/boms/boms.service';
import { CostsService } from '../../modules/costs/costs.service';
import { ExchangeRatesService } from '../../modules/costs/exchange-rates.service';
import { CreditNotesService } from '../../modules/invoices/credit-notes.service';
import { InvoiceDraftsService } from '../../modules/invoices/invoice-drafts.service';
import { InvoiceIssuingService } from '../../modules/invoices/invoice-issuing.service';
import { BorrowedCorrectionsService } from '../../modules/loans/borrowed-corrections.service';
import { BorrowedRecordsService } from '../../modules/loans/borrowed-records.service';
import { CloseService } from '../../modules/loans/close.service';
import { HandOverService } from '../../modules/loans/hand-over.service';
import { LentRecordsService } from '../../modules/loans/lent-records.service';
import { MoveDayService } from '../../modules/loans/move-day.service';
import { ReportSoldService } from '../../modules/loans/report-sold.service';
import { TakeBackService } from '../../modules/loans/take-back.service';
import { LocationsService } from '../../modules/locations/locations.service';
import { OrderLifecycleService } from '../../modules/orders/order-lifecycle.service';
import { OrderReceiptsService } from '../../modules/orders/order-receipts.service';
import { PickListsService } from '../../modules/orders/pick-lists.service';
import { ReturnsService } from '../../modules/orders/returns.service';
import { ShippingService } from '../../modules/orders/shipping.service';
import { PartnerAddressesService } from '../../modules/partners/partner-addresses.service';
import { PartnersService } from '../../modules/partners/partners.service';
import { PriceListsService } from '../../modules/price-lists/price-lists.service';
import { ProductionCloseService } from '../../modules/production-orders/production-close.service';
import { ProductionExecutionService } from '../../modules/production-orders/production-execution.service';
import { ProductionOrdersService } from '../../modules/production-orders/production-orders.service';
import { ProductCategoriesService } from '../../modules/products/product-categories.service';
import { ProductsService } from '../../modules/products/products.service';
import { ReturnAuthorizationsService } from '../../modules/return-authorizations/return-authorizations.service';
import { CountSheetCountsService } from '../../modules/stock/count-sheet-counts.service';
import { CountSheetSubmitService } from '../../modules/stock/count-sheet-submit.service';
import { CountSheetsService } from '../../modules/stock/count-sheets.service';
import { LotChangesService } from '../../modules/stock/lot-changes.service';
import { LotTrackingService } from '../../modules/stock/lot-tracking.service';
import { LotsService } from '../../modules/stock/lots.service';
import { ReorderPointsService } from '../../modules/stock/reorder-points.service';
import { StockService } from '../../modules/stock/stock.service';
import { ShipBackService } from '../../modules/supplier-returns/ship-back.service';
import { SupplierAnswersService } from '../../modules/supplier-returns/supplier-answers.service';
import { SupplierReturnsService } from '../../modules/supplier-returns/supplier-returns.service';
import { TaxCodesService } from '../../modules/tax-codes/tax-codes.service';
import { TenantDb } from '../tenant-db.service';

/**
 * Every service the volume seed calls, resolved once.
 *
 * The same ones seed:demo uses, for the same reason: what the seed writes
 * has been through the validation, locking and valuation a request goes
 * through, so stock, the ledger and valuations agree by construction.
 */
export interface Services {
  organization: OrganizationsService;
  products: ProductsService;
  categories: ProductCategoriesService;
  locations: LocationsService;
  partners: PartnersService;
  partnerAddresses: PartnerAddressesService;
  taxCodes: TaxCodesService;
  exchangeRates: ExchangeRatesService;
  costs: CostsService;
  priceLists: PriceListsService;
  orders: OrderLifecycleService;
  receipts: OrderReceiptsService;
  shipping: ShippingService;
  pickLists: PickListsService;
  returns: ReturnsService;
  stock: StockService;
  lotChanges: LotChangesService;
  lotTracking: LotTrackingService;
  lots: LotsService;
  boms: BomsService;
  runs: ProductionOrdersService;
  execution: ProductionExecutionService;
  closing: ProductionCloseService;
  invoiceDrafts: InvoiceDraftsService;
  invoiceIssuing: InvoiceIssuingService;
  creditNotes: CreditNotesService;
  rmas: ReturnAuthorizationsService;
  supplierReturns: SupplierReturnsService;
  shipBacks: ShipBackService;
  supplierAnswers: SupplierAnswersService;
  lentRecords: LentRecordsService;
  handOvers: HandOverService;
  takeBacks: TakeBackService;
  closes: CloseService;
  dayMoves: MoveDayService;
  reportSold: ReportSoldService;
  borrowedRecords: BorrowedRecordsService;
  borrowedCorrections: BorrowedCorrectionsService;
  reorderPoints: ReorderPointsService;
  countSheets: CountSheetsService;
  countSheetCounts: CountSheetCountsService;
  countSheetSubmit: CountSheetSubmitService;
  tenantDb: TenantDb;
}

export function servicesOf(app: INestApplicationContext): Services {
  return {
    organization: app.get(OrganizationsService),
    products: app.get(ProductsService),
    categories: app.get(ProductCategoriesService),
    locations: app.get(LocationsService),
    partners: app.get(PartnersService),
    partnerAddresses: app.get(PartnerAddressesService),
    taxCodes: app.get(TaxCodesService),
    exchangeRates: app.get(ExchangeRatesService),
    costs: app.get(CostsService),
    priceLists: app.get(PriceListsService),
    orders: app.get(OrderLifecycleService),
    receipts: app.get(OrderReceiptsService),
    shipping: app.get(ShippingService),
    pickLists: app.get(PickListsService),
    returns: app.get(ReturnsService),
    stock: app.get(StockService),
    lotChanges: app.get(LotChangesService),
    lotTracking: app.get(LotTrackingService),
    lots: app.get(LotsService),
    boms: app.get(BomsService),
    runs: app.get(ProductionOrdersService),
    execution: app.get(ProductionExecutionService),
    closing: app.get(ProductionCloseService),
    invoiceDrafts: app.get(InvoiceDraftsService),
    invoiceIssuing: app.get(InvoiceIssuingService),
    creditNotes: app.get(CreditNotesService),
    rmas: app.get(ReturnAuthorizationsService),
    supplierReturns: app.get(SupplierReturnsService),
    shipBacks: app.get(ShipBackService),
    supplierAnswers: app.get(SupplierAnswersService),
    lentRecords: app.get(LentRecordsService),
    handOvers: app.get(HandOverService),
    takeBacks: app.get(TakeBackService),
    closes: app.get(CloseService),
    dayMoves: app.get(MoveDayService),
    reportSold: app.get(ReportSoldService),
    borrowedRecords: app.get(BorrowedRecordsService),
    borrowedCorrections: app.get(BorrowedCorrectionsService),
    reorderPoints: app.get(ReorderPointsService),
    countSheets: app.get(CountSheetsService),
    countSheetCounts: app.get(CountSheetCountsService),
    countSheetSubmit: app.get(CountSheetSubmitService),
    tenantDb: app.get(TenantDb),
  };
}
