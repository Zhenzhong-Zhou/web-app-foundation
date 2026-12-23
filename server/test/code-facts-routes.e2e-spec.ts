import type { INestApplication } from '@nestjs/common';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';

import { createRouteReadingApp, routesOf } from './utils/routes';

/**
 * Every write route keeps its codes' facts, or says why it has none to
 * keep (ADR-095, R6, 10a).
 *
 * A code's kept facts are written by the save that changes them, never by
 * a trigger, so a route that changes one of the eleven tables a fact reads
 * and forgets keepCodeFacts leaves a count wrong until the hourly
 * comparison finds it. The tables: stock levels and movements, lots,
 * places, runs and their lines, orders and their lines, reorder points,
 * items and codes, the value rows, and the organization's time zone. As
 * permission-coverage and audit-coverage do for theirs, this names every
 * write route on one list or the other, so a new one is a decision written
 * down: which facts it changes, or why it changes none.
 *
 * A route on the first list takes lockCodes first and keepCodeFacts last,
 * or the organization's lock alone for a wide write (S10a); that what it
 * writes is the worked-out rule's is for the tests that compare the kept
 * rows with workedOutFacts.
 */
const WRITE_METHODS = new Set([
  RequestMethod.POST,
  RequestMethod.PATCH,
  RequestMethod.PUT,
  RequestMethod.DELETE,
]);

/** The routes that change a fact, and what of it. `Controller.method`. */
const KEEPS_FACTS = new Map<string, string>([
  [
    'OrdersController.update',
    'Confirmed, cancelled or closed: every line still needed or coming, or no longer; its lines’ codes',
  ],
  [
    'OrdersController.updateLine',
    'A confirmed line’s quantity: still needed or coming',
  ],
  ['OrdersController.closeLine', 'Still needed or coming falls'],
  ['OrdersController.reopenLine', 'Still needed or coming rises again'],
  [
    'OrdersController.receive',
    'Coming falls; usable stock and expiry rise; it may wait for a cost',
  ],
  [
    'ShipmentsController.ship',
    'Usable stock and still needed fall; every code locked before its holds are read',
  ],
  [
    'ShipmentsController.void',
    'Usable stock and still needed rise; a closed order reopens, so every code on the order',
  ],
  ['ReturnsController.receive', 'Usable stock and expiry; it may wait'],
  [
    'SupplierReturnsController.shipBack',
    'Stock goes back to its supplier: usable stock, expiry and listed fall; every code locked before its holds are read (ADR-098, R3)',
  ],
  [
    'SupplierReturnsController.undoShipBack',
    'Each lot back on the shelf it left: usable stock, expiry and listed rise (R4)',
  ],
  [
    'LentRecordsController.handOver',
    'Each lot to the holder’s place: usable stock and expiry fall, held for no one; every code locked before its holds are read (ADR-099, R3)',
  ],
  [
    'LentRecordsController.raiseAndHandOver',
    'Raised and handed over in one save: as Hand over, each lot to the holder’s place, usable stock and expiry fall; every code locked before its holds are read (ADR-099, Q4b)',
  ],
  [
    'LentRecordsController.undoHandOver',
    'Each lot back on the shelf it left: usable stock and expiry rise (E11)',
  ],
  [
    'LentRecordsController.takeBack',
    'Each lot from the holder’s place to its shelf: usable stock and expiry rise where it is marked available (R4)',
  ],
  [
    'LentRecordsController.undoTakeBack',
    'Its goods to the holder’s place again: usable stock and expiry fall (E11)',
  ],
  [
    'LentRecordsController.close',
    'Each pile out of the holder’s place: on hand falls, usable unchanged (R5)',
  ],
  [
    'LentRecordsController.undoClose',
    'What the close took back at the holder’s place: on hand rises, usable unchanged (R5)',
  ],
  [
    'LentRecordsController.reportSold',
    'A confirmed sale shipped whole out of the store’s place: on hand falls, usable unchanged; every code locked before what is with the store is read (ADR-099, amended, R4)',
  ],
  [
    'ProductionOrdersController.release',
    'The output’s coming; each stocked component’s usable stock, issued in place with no movement',
  ],
  [
    'ProductionOrdersController.recordOutput',
    'The output’s usable stock, coming and expiry; it waits until close',
  ],
  [
    'ProductionOrdersController.close',
    'Components consumed; the output’s coming ends and its waiting clears',
  ],
  [
    'ProductionOrdersController.cancel',
    'A released run’s output stops coming and its components stop being subtracted, with no movement',
  ],
  [
    'CountSheetsController.submit',
    'Each difference a correction: usable stock, expiry and listed; an overage may wait for a cost; every line’s code locked before its stock is read (ADR-101, R6)',
  ],
  [
    'StockController.record',
    'A movement by hand: usable stock, expiry and listed; it may wait',
  ],
  [
    'StockController.updateLot',
    'A lot’s expiry: usable stock and expiry on hand',
  ],
  [
    'StockController.moveToLot',
    'Usable stock where the lots differ in being expired; expiry; the waiting follows',
  ],
  [
    'LotTrackingController.start',
    'The start lot’s day; the waiting pools move to the lot',
  ],
  ['ReorderPointsController.create', 'Listed, and a status'],
  ['ReorderPointsController.update', 'The status, by the point'],
  ['ReorderPointsController.remove', 'Listed, and no status'],
  [
    'CostsController.setCost',
    'Waiting stops, for the row and the lot changes that waited on it',
  ],
  [
    'LocationsController.update',
    'A place marked available or not: every code held there, the organization’s lock alone (S10a)',
  ],
  [
    'ProductsController.changeMany',
    'In use or not: the status of every code of up to 500 items, the organization’s lock alone (S10a)',
  ],
  [
    'ProductsController.update',
    'Its type, what waits of every code, the organization’s lock alone (S10a); Discontinue, its codes’ status',
  ],
  ['ProductsController.updateVariant', 'In use or not: the code’s status'],
  ['ProductsController.create', 'A new code, its facts empty'],
  ['ProductsController.addVariant', 'A new code, its facts empty'],
  [
    'OrganizationController.update',
    'Another time zone moves today: the fill is set back, every code worked out until filled again (S11a)',
  ],
]);

const ACCOUNT =
  'The person’s own account, sign-in or session: no organization’s stock';
const OWN_VIEW =
  'What one person sees, their Home, notices or history: no fact';
const TEAM = 'Members, roles and invitations: none of the tables';
const UPLOAD =
  'An upload changes nothing until a record uses it, and no fact reads one';
const RECIPE =
  'A recipe: a run reads it as it is released, which keeps the facts then (ADR-040)';
const PARTNER = 'Partners, their addresses and contacts: none of the tables';
const PRICE =
  'Prices, lists, tax codes and rates: no fact reads one (ADR-048: nothing waiting is cleared by a rate)';
const INVOICE = 'Invoices and credit notes write none of the tables (ADR-046)';
const DRAFT =
  'A draft order or run: it counts for nothing until confirmed or released';
const RMA =
  'A return authorization: its replacement is a draft sale, its receipt the return’s route';
const SUPPLIER_RETURN =
  'A supplier return raised, changed or cancelled: nothing moves until Ship back (ADR-098)';
const LENT_RECORD =
  'A lent record raised, changed or cancelled: nothing moves until Hand over (ADR-099, R2)';
const COUNT_SHEET =
  'A count sheet started, counted, sent back or cancelled: nothing moves until Submit (ADR-101)';
const SUPPLIER_ANSWER =
  'A supplier’s answer, recorded or removed: a record, no payables, nothing moves (ADR-098, R5)';
const BORROWED_RECORD =
  'Another party’s goods here, a record outside stock: no stock row, count or value changes (ADR-099, R7)';
const ITEM_TEXT =
  'An item’s names, images, translations or category: no fact reads them';
const SETTING = 'An organization’s setting no fact reads';
const READS_ONLY = 'Reads only, a POST because the question has a body';

/** The write routes that change no fact, each with its reason. */
const NO_FACTS = new Map<string, string>([
  ['AccountController.cancelDeletion', ACCOUNT],
  ['AccountController.changePassword', ACCOUNT],
  ['AccountController.leaveOrganization', ACCOUNT],
  ['AccountController.removePhoto', ACCOUNT],
  ['AccountController.requestDeletion', ACCOUNT],
  ['AccountController.revokeSession', ACCOUNT],
  ['AccountController.setPhoto', ACCOUNT],
  ['AccountController.updateProfile', ACCOUNT],
  ['AuthController.forgotPassword', ACCOUNT],
  ['AuthController.login', ACCOUNT],
  ['AuthController.logout', ACCOUNT],
  [
    'AuthController.register',
    'A new organization starts filled, with no code (provisionOrganization)',
  ],
  ['AuthController.resendVerification', ACCOUNT],
  ['AuthController.resetPassword', ACCOUNT],
  ['AuthController.verifyEmail', ACCOUNT],
  ['WorkController.updateDetails', ACCOUNT],
  ['BomsController.addLine', RECIPE],
  ['BomsController.archive', RECIPE],
  ['BomsController.create', RECIPE],
  ['BomsController.duplicate', RECIPE],
  ['BomsController.promote', RECIPE],
  ['BomsController.removeLine', RECIPE],
  ['BomsController.update', RECIPE],
  ['BomsController.updateLine', RECIPE],
  ['CostsController.setRate', PRICE],
  [
    'ErrorsController.report',
    'Relays a browser’s error report, stores nothing',
  ],
  ['FilesController.uploadLogo', UPLOAD],
  ['FilesController.uploadProductImage', UPLOAD],
  ['FilesController.uploadSquareLogo', UPLOAD],
  ['HomeController.dismiss', OWN_VIEW],
  ['HomeController.dismissWelcome', OWN_VIEW],
  ['HomeController.resetLayout', OWN_VIEW],
  ['HomeController.saveLayout', OWN_VIEW],
  ['HomeController.show', OWN_VIEW],
  ['HomeController.showWelcome', OWN_VIEW],
  ['HomeController.skipTeam', OWN_VIEW],
  ['NotificationsController.markAllRead', OWN_VIEW],
  ['NotificationsController.markRead', OWN_VIEW],
  ['RecentController.clear', OWN_VIEW],
  ['RecentController.record', OWN_VIEW],
  ['InvitationsController.accept', TEAM],
  ['InvitationsController.copyLink', TEAM],
  ['InvitationsController.invite', TEAM],
  ['InvitationsController.read', TEAM],
  ['InvitationsController.resend', TEAM],
  ['InvitationsController.revoke', TEAM],
  ['RolesController.create', TEAM],
  ['RolesController.move', TEAM],
  ['RolesController.remove', TEAM],
  ['RolesController.update', TEAM],
  ['UsersController.remove', TEAM],
  ['UsersController.update', TEAM],
  ['InvoicesController.create', INVOICE],
  ['InvoicesController.credit', INVOICE],
  ['InvoicesController.delete', INVOICE],
  ['InvoicesController.issue', INVOICE],
  ['InvoicesController.previewCredit', INVOICE],
  ['InvoicesController.update', INVOICE],
  ['InvoicesController.updateLine', INVOICE],
  ['InvoicesController.void', INVOICE],
  [
    'LocationsController.create',
    'A new place holds nothing, so no code’s usable stock changes',
  ],
  ['LocationsController.removeAddress', 'A site’s address: no fact'],
  ['LocationsController.setAddress', 'A site’s address: no fact'],
  ['NumberingController.update', SETTING],
  ['OrganizationController.setAddress', SETTING],
  [
    'OrganizationDeletionController.cancelDeletion',
    'Schedules nothing to change; a deletion takes the kept rows by cascade (R12)',
  ],
  [
    'OrganizationDeletionController.requestDeletion',
    'Schedules a deletion, which takes the kept rows by cascade (R12)',
  ],
  [
    'OrganizationStartController.start',
    'A new organization starts filled, with no code (provisionOrganization)',
  ],
  ['OrdersController.addLine', DRAFT],
  ['OrdersController.create', DRAFT],
  ['OrdersController.duplicate', DRAFT],
  ['OrdersController.removeLine', DRAFT],
  ['OrdersController.useListPrice', PRICE],
  [
    'PickListsController.print',
    'A pick list printed: its own tables, which no fact reads, and no hold (ADR-097)',
  ],
  ['ProductionOrdersController.create', DRAFT],
  ['ProductionOrdersController.update', DRAFT],
  ['PartnerAddressesController.create', PARTNER],
  ['PartnerAddressesController.retire', PARTNER],
  ['PartnerAddressesController.update', PARTNER],
  ['PartnerContactsController.create', PARTNER],
  ['PartnerContactsController.retire', PARTNER],
  ['PartnerContactsController.update', PARTNER],
  ['PartnersController.create', PARTNER],
  ['PartnersController.update', PARTNER],
  ['PriceListsController.create', PRICE],
  ['PriceListsController.removeItem', PRICE],
  ['PriceListsController.setItem', PRICE],
  ['PriceListsController.update', PRICE],
  ['TaxCodesController.create', PRICE],
  ['TaxCodesController.update', PRICE],
  ['ProductCategoriesController.create', ITEM_TEXT],
  ['ProductCategoriesController.remove', ITEM_TEXT],
  ['ProductCategoriesController.update', ITEM_TEXT],
  [
    'ProductLicencesController.create',
    'A licence: a run reads it as it is released',
  ],
  [
    'ProductLicencesController.update',
    'A licence: a run reads it as it is released',
  ],
  ['ProductNameLanguageController.choose', ITEM_TEXT],
  ['ProductsController.addImage', ITEM_TEXT],
  ['ProductsController.orderImages', ITEM_TEXT],
  ['ProductsController.removeImage', ITEM_TEXT],
  ['ProductsController.setTranslations', ITEM_TEXT],
  ['ProductsController.setVariantTranslations', ITEM_TEXT],
  ['ReturnAuthorizationsController.cancel', RMA],
  ['ReturnAuthorizationsController.close', RMA],
  ['ReturnAuthorizationsController.create', RMA],
  ['ReturnAuthorizationsController.linkReturn', RMA],
  ['ReturnAuthorizationsController.raiseReplacement', RMA],
  ['ReturnAuthorizationsController.update', RMA],
  ['ShipmentsController.preview', READS_ONLY],
  [
    'ShipmentsController.updateDetails',
    'A shipment’s carrier and tracking number: text no fact reads (ADR-097, S15a)',
  ],
  ['BorrowedRecordsController.cancel', BORROWED_RECORD],
  ['BorrowedRecordsController.giveBack', BORROWED_RECORD],
  ['BorrowedRecordsController.lostOrDamaged', BORROWED_RECORD],
  ['BorrowedRecordsController.moveDay', BORROWED_RECORD],
  ['BorrowedRecordsController.record', BORROWED_RECORD],
  ['BorrowedRecordsController.undoGiveBack', BORROWED_RECORD],
  ['BorrowedRecordsController.undoLostOrDamaged', BORROWED_RECORD],
  ['BorrowedRecordsController.update', BORROWED_RECORD],
  [
    'CountSheetsController.addLine',
    'A line added to a sheet for stock found, its book zero: the item is read, and no stock row, lot or movement is written until Submit (ADR-101, R17)',
  ],
  ['CountSheetsController.cancel', COUNT_SHEET],
  ['CountSheetsController.countAgain', COUNT_SHEET],
  ['CountSheetsController.finishCounting', COUNT_SHEET],
  ['CountSheetsController.saveCount', COUNT_SHEET],
  [
    'CountSheetsController.saveWhy',
    'Why a line differs and its note, kept on the line: Submit writes them on the correction (ADR-101, R16)',
  ],
  ['CountSheetsController.start', COUNT_SHEET],
  ['LentRecordsController.cancel', LENT_RECORD],
  [
    'LentRecordsController.moveDay',
    'The day expected back and its History: lent stock is not usable whatever its day, so no fact reads it (ADR-099, R6)',
  ],
  ['LentRecordsController.handOverNowPlan', READS_ONLY],
  ['LentRecordsController.handOverNowPlaces', READS_ONLY],
  ['LentRecordsController.raise', LENT_RECORD],
  ['LentRecordsController.update', LENT_RECORD],
  [
    'LentRecordsController.updateHandOver',
    'Received by: text no fact reads (ADR-099, E4)',
  ],
  ['SupplierReturnsController.cancel', SUPPLIER_RETURN],
  ['SupplierReturnsController.previewCredit', READS_ONLY],
  ['SupplierReturnsController.raise', SUPPLIER_RETURN],
  ['SupplierReturnsController.recordAnswer', SUPPLIER_ANSWER],
  ['SupplierReturnsController.removeAnswer', SUPPLIER_ANSWER],
  ['SupplierReturnsController.update', SUPPLIER_RETURN],
  [
    'SupplierReturnsController.updateShipment',
    'A supplier return’s carrier, tracking number and who collected: text no fact reads (ADR-098, R3)',
  ],
]);

describe('code facts coverage', () => {
  let app: INestApplication;
  let writes: string[];

  beforeAll(async () => {
    app = await createRouteReadingApp();
    writes = routesOf(app)
      .filter(({ handler }) =>
        WRITE_METHODS.has(
          Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod,
        ),
      )
      .map(({ key }) => key);
  });

  afterAll(async () => {
    await app.close();
  });

  it('names every write route: the facts it keeps, or why it has none', () => {
    const unnamed = writes.filter(
      (key) => !KEEPS_FACTS.has(key) && !NO_FACTS.has(key),
    );

    // Named rather than counted: a failure says which route to decide.
    expect(unnamed.sort()).toEqual([]);
  });

  it('names a route on one list alone', () => {
    expect([...KEEPS_FACTS.keys()].filter((key) => NO_FACTS.has(key))).toEqual(
      [],
    );
  });

  /** An entry left after its route went is a decision nobody re-reads. */
  it('has no stale entries', () => {
    const routes = new Set(writes);
    const stale = [...KEEPS_FACTS.keys(), ...NO_FACTS.keys()].filter(
      (key) => !routes.has(key),
    );

    expect(stale).toEqual([]);
  });
});
