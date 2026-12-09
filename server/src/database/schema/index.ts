/**
 * Every table must be re-exported here.
 *
 * DatabaseModule does `import * as schema from './schema'` and drizzle-kit
 * globs this folder — a table missing from this file silently does not exist:
 * no migration is generated and no query type-checks against it.
 */
export * from './account-events';
export * from './addresses';
export * from './audit-log';
export * from './auth-tokens';
export * from './bom-lines';
export * from './boms';
export * from './code-facts';
export * from './contacts';
export * from './credit-note-lines';
export * from './credit-note-taxes';
export * from './credit-notes';
export * from './document-numbering';
export * from './document-sequences';
export * from './exchange-rates';
export * from './files';
export * from './invitation-roles';
export * from './invitations';
export * from './invoice-line-taxes';
export * from './invoice-lines';
export * from './invoice-taxes';
export * from './invoices';
export * from './lent-record-closes';
export * from './lent-record-day-moves';
export * from './lent-record-lines';
export * from './lent-record-lots';
export * from './lent-record-take-backs';
export * from './lent-records';
export * from './locations';
export * from './lot-former-codes';
export * from './lots';
export * from './membership-roles';
export * from './memberships';
export * from './notifications';
export * from './order-lines';
export * from './order-returns';
export * from './orders';
export * from './organization-invitations';
export * from './organizations';
export * from './partners';
export * from './permissions';
export * from './pick-lists';
export * from './price-list-items';
export * from './price-lists';
export * from './product-categories';
export * from './product-images';
export * from './product-licences';
export * from './product-translations';
export * from './product-variants';
export * from './production-order-lines';
export * from './production-orders';
export * from './products';
export * from './recent-records';
export * from './reorder-points';
export * from './return-authorization-lines';
export * from './return-authorizations';
export * from './role-permissions';
export * from './roles';
export * from './sessions';
export * from './shipments';
export * from './stock-levels';
export * from './stock-movements';
export * from './stock-valuations';
export * from './supplier-return-credits';
export * from './supplier-return-lines';
export * from './supplier-return-lots';
export * from './supplier-returns';
export * from './tax-code-components';
export * from './tax-codes';
export * from './users';
export * from './valuation-pools';
export * from './variant-translations';
