import type { ComponentType } from 'react';

import {
  AccountPage,
  AuditPage,
  BorrowedRecordPage,
  CategoriesPage,
  CountSheetPage,
  CreateOrderPage,
  CreditNoteDetailPage,
  CreditNotesPage,
  EditRolePage,
  ExchangeRatesPage,
  HomePage,
  InventoryPage,
  InvoiceDetailPage,
  InvoicesPage,
  LentAndBorrowedPage,
  LentRecordPage,
  LicencesPage,
  LocationsPage,
  LotSearchPage,
  LotTracePage,
  MembersPage,
  MovementsPage,
  NewRolePage,
  OrderDetailPage,
  OrdersPage,
  OrganizationPage,
  PartnerDetailPage,
  PartnersPage,
  PeoplePage,
  PersonPage,
  PriceListDetailPage,
  PriceListsPage,
  ProductDetailPage,
  ProductionOrderDetailPage,
  ProductionOrdersPage,
  ProductsPage,
  ReturnsPage,
  RmaDetailPage,
  RolePage,
  RolesPage,
  SessionsPage,
  StockValuePage,
  SupplierReturnPage,
  TaxCodesPage,
  YourActivityPage,
} from './pages';

export interface SignedInRoute {
  /** As the router matches it: `/orders/:id`. */
  path: string;
  page: ComponentType;
  /**
   * Home, or a page that is one form: `lg`'s 1,200 px frame, centred where
   * the others' 1,600 px one is (layout/frame.ts; ADR-090, amended
   * November 2026). This list is the only place a page's width is set.
   */
  narrower?: true;
}

/**
 * Every page behind the app layout, which App.tsx renders as its routes.
 * One list, so Help's check (help/guides.test.ts) reads the routes the
 * router does, and a page added here without a guide fails a test rather
 * than opening Help on nothing (ADR-079).
 */
export const SIGNED_IN_ROUTES: SignedInRoute[] = [
  { path: '/', page: HomePage, narrower: true },
  { path: '/account', page: AccountPage, narrower: true },
  { path: '/account/sessions', page: SessionsPage },
  { path: '/account/activity', page: YourActivityPage },
  { path: '/people', page: PeoplePage },
  { path: '/people/:userId', page: PersonPage },
  { path: '/members', page: MembersPage },
  { path: '/settings/roles', page: RolesPage },
  { path: '/settings/roles/new', page: NewRolePage },
  { path: '/settings/roles/:id', page: RolePage },
  { path: '/settings/roles/:id/edit', page: EditRolePage },
  { path: '/audit', page: AuditPage },
  { path: '/settings/organization', page: OrganizationPage, narrower: true },
  { path: '/settings/tax-codes', page: TaxCodesPage },
  { path: '/settings/exchange-rates', page: ExchangeRatesPage },
  { path: '/settings/categories', page: CategoriesPage },
  { path: '/settings/price-lists', page: PriceListsPage },
  { path: '/settings/price-lists/:id', page: PriceListDetailPage },
  { path: '/costs', page: StockValuePage },
  { path: '/items', page: ProductsPage },
  { path: '/items/:id', page: ProductDetailPage },
  { path: '/licences', page: LicencesPage },
  { path: '/inventory', page: InventoryPage },
  // Its third tab, at an address of its own (ADR-101).
  { path: '/inventory/count-sheets', page: InventoryPage },
  { path: '/inventory/count-sheets/:id', page: CountSheetPage },
  { path: '/movements', page: MovementsPage },
  { path: '/lots', page: LotSearchPage },
  { path: '/lots/:id', page: LotTracePage },
  { path: '/locations', page: LocationsPage },
  { path: '/partners', page: PartnersPage },
  { path: '/partners/:id', page: PartnerDetailPage },
  { path: '/orders', page: OrdersPage },
  { path: '/orders/new', page: CreateOrderPage },
  { path: '/orders/:id', page: OrderDetailPage },
  { path: '/invoices', page: InvoicesPage },
  { path: '/invoices/:id', page: InvoiceDetailPage },
  { path: '/credit-notes', page: CreditNotesPage },
  { path: '/credit-notes/:id', page: CreditNoteDetailPage },
  { path: '/return-authorizations', page: ReturnsPage },
  { path: '/return-authorizations/:id', page: RmaDetailPage },
  { path: '/supplier-returns/:id', page: SupplierReturnPage },
  { path: '/lent-records', page: LentAndBorrowedPage },
  { path: '/lent-records/:id', page: LentRecordPage },
  { path: '/borrowed-records/:id', page: BorrowedRecordPage },
  { path: '/production', page: ProductionOrdersPage },
  { path: '/production/:id', page: ProductionOrderDetailPage },
];
