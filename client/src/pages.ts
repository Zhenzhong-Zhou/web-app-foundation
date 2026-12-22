import { lazyNamed } from './lib/lazy-named';

/**
 * Every page behind the app layout, split into its own chunk.
 *
 * Here rather than in App.tsx so that file stays about routing and guards.
 * The list is also the answer to "what does a signed-in user download" —
 * nothing on it is in the initial bundle.
 *
 * Deliberately absent: the auth pages and AppLayout. They are the first paint
 * for an unauthenticated visitor and the shell for everyone else, so splitting
 * them trades a bundle saving for a round trip on the one screen where nothing
 * is cached yet. App.tsx imports those directly.
 */
export const AccountPage = lazyNamed(
  () => import('./account/account-page'),
  'AccountPage',
);

export const SessionsPage = lazyNamed(
  () => import('./account/sessions-page'),
  'SessionsPage',
);
export const YourActivityPage = lazyNamed(
  () => import('./audit/audit-page'),
  'YourActivityPage',
);
export const PeoplePage = lazyNamed(
  () => import('./people/people-page'),
  'PeoplePage',
);
export const PersonPage = lazyNamed(
  () => import('./people/person-page'),
  'PersonPage',
);

export const AuditPage = lazyNamed(
  () => import('./audit/audit-page'),
  'AuditPage',
);

export const MembersPage = lazyNamed(
  () => import('./members/members-page'),
  'MembersPage',
);

export const RolesPage = lazyNamed(
  () => import('./roles/roles-page'),
  'RolesPage',
);

export const RolePage = lazyNamed(
  () => import('./roles/role-page'),
  'RolePage',
);

export const NewRolePage = lazyNamed(
  () => import('./roles/role-editor-page'),
  'NewRolePage',
);

export const EditRolePage = lazyNamed(
  () => import('./roles/role-editor-page'),
  'EditRolePage',
);

export const ProductsPage = lazyNamed(
  () => import('./products/products-page'),
  'ProductsPage',
);

export const ProductDetailPage = lazyNamed(
  () => import('./products/product-detail-page'),
  'ProductDetailPage',
);

export const LicencesPage = lazyNamed(
  () => import('./licences/licences-page'),
  'LicencesPage',
);

export const OrganizationPage = lazyNamed(
  () => import('./settings/organization-page'),
  'OrganizationPage',
);

export const TaxCodesPage = lazyNamed(
  () => import('./settings/tax-codes-page'),
  'TaxCodesPage',
);

export const CategoriesPage = lazyNamed(
  () => import('./products/categories-page'),
  'CategoriesPage',
);

export const ExchangeRatesPage = lazyNamed(
  () => import('./settings/exchange-rates-page'),
  'ExchangeRatesPage',
);

export const PriceListsPage = lazyNamed(
  () => import('./price-lists/price-lists-page'),
  'PriceListsPage',
);

export const PriceListDetailPage = lazyNamed(
  () => import('./price-lists/price-list-detail-page'),
  'PriceListDetailPage',
);

export const StockValuePage = lazyNamed(
  () => import('./costs/stock-value-page'),
  'StockValuePage',
);

export const InventoryPage = lazyNamed(
  () => import('./inventory/inventory-page'),
  'InventoryPage',
);

export const CountSheetPage = lazyNamed(
  () => import('./inventory/count-sheet-page'),
  'CountSheetPage',
);

export const MovementsPage = lazyNamed(
  () => import('./inventory/movements-page'),
  'MovementsPage',
);

export const LotSearchPage = lazyNamed(
  () => import('./inventory/lot-trace-page'),
  'LotSearchPage',
);

export const LotTracePage = lazyNamed(
  () => import('./inventory/lot-trace-page'),
  'LotTracePage',
);

export const LocationsPage = lazyNamed(
  () => import('./locations/locations-page'),
  'LocationsPage',
);

export const PartnersPage = lazyNamed(
  () => import('./partners/partners-page'),
  'PartnersPage',
);

export const PartnerDetailPage = lazyNamed(
  () => import('./partners/partner-detail-page'),
  'PartnerDetailPage',
);

export const OrdersPage = lazyNamed(
  () => import('./orders/orders-page'),
  'OrdersPage',
);

export const CreateOrderPage = lazyNamed(
  () => import('./orders/create-order-page'),
  'CreateOrderPage',
);

export const OrderDetailPage = lazyNamed(
  () => import('./orders/order-detail-page'),
  'OrderDetailPage',
);

export const InvoicesPage = lazyNamed(
  () => import('./invoices/invoices-page'),
  'InvoicesPage',
);

export const InvoiceDetailPage = lazyNamed(
  () => import('./invoices/invoice-detail-page'),
  'InvoiceDetailPage',
);

export const HomePage = lazyNamed(() => import('./home/home-page'), 'HomePage');

export const CreditNotesPage = lazyNamed(
  () => import('./invoices/credit-notes-page'),
  'CreditNotesPage',
);

export const CreditNoteDetailPage = lazyNamed(
  () => import('./invoices/credit-note-detail-page'),
  'CreditNoteDetailPage',
);

export const ReturnsPage = lazyNamed(
  () => import('./rmas/returns-page'),
  'ReturnsPage',
);

export const LentAndBorrowedPage = lazyNamed(
  () => import('./loans/lent-and-borrowed-page'),
  'LentAndBorrowedPage',
);

export const LentRecordPage = lazyNamed(
  () => import('./loans/lent-record-page'),
  'LentRecordPage',
);

export const BorrowedRecordPage = lazyNamed(
  () => import('./loans/borrowed-record-page'),
  'BorrowedRecordPage',
);

export const RmaDetailPage = lazyNamed(
  () => import('./rmas/rma-detail-page'),
  'RmaDetailPage',
);

export const SupplierReturnPage = lazyNamed(
  () => import('./supplier-returns/supplier-return-page'),
  'SupplierReturnPage',
);

export const ProductionOrdersPage = lazyNamed(
  () => import('./production/production-orders-page'),
  'ProductionOrdersPage',
);

export const ProductionOrderDetailPage = lazyNamed(
  () => import('./production/production-order-detail-page'),
  'ProductionOrderDetailPage',
);
