// First, before AppModule reads its settings: a seed never asks the leak
// lookup (ADR-096).
import '../config/leak-check-off';

import { Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { and, eq, sql } from 'drizzle-orm';

import { AppModule } from '../app.module';
import type { Locale } from '../common/locales';
import { AUDIT_ACTIONS } from '../core/audit/audit-actions';
import { AuthService } from '../core/auth/auth.service';
import { rolesOfMember } from '../core/authorization/member-roles';
import { holdsOwner } from '../core/authorization/owner';
import { SYSTEM_ROLES } from '../core/authorization/permissions';
import { FilesService } from '../core/files/files.service';
import { OrganizationsService } from '../core/organizations/organizations.service';
import { BomsService } from '../modules/boms/boms.service';
import { CostsService } from '../modules/costs/costs.service';
import { ExchangeRatesService } from '../modules/costs/exchange-rates.service';
import { CreditNotesService } from '../modules/invoices/credit-notes.service';
import { InvoiceDraftsService } from '../modules/invoices/invoice-drafts.service';
import { InvoiceIssuingService } from '../modules/invoices/invoice-issuing.service';
import { LocationsService } from '../modules/locations/locations.service';
import { PartnerAddressesService } from '../modules/partners/partner-addresses.service';
import { PartnersService } from '../modules/partners/partners.service';
import { PriceListsService } from '../modules/price-lists/price-lists.service';
import { ProductLicencesService } from '../modules/product-licences/product-licences.service';
import { ProductionCloseService } from '../modules/production-orders/production-close.service';
import { ProductionExecutionService } from '../modules/production-orders/production-execution.service';
import { ProductionOrdersService } from '../modules/production-orders/production-orders.service';
import { ProductsService } from '../modules/products/products.service';
import { RecentService } from '../modules/recent/recent.service';
import { ReturnAuthorizationsService } from '../modules/return-authorizations/return-authorizations.service';
import { fillOrganization } from '../modules/stock/code-facts-upkeep';
import { StockService } from '../modules/stock/stock.service';
import { TaxCodesService } from '../modules/tax-codes/tax-codes.service';
import { type Database, UNSAFE_GLOBAL_DB } from './database.module';
import {
  lots,
  memberships,
  organizations,
  productVariants,
  users,
} from './schema';
import { auditor, recordOpeningHistory } from './seed-demo-audit';
import { addCategories } from './seed-demo-categories';
import { addConsignment } from './seed-demo-consignment';
import { addCountSheets } from './seed-demo-counts';
import { addLoans } from './seed-demo-loans';
import { addLots } from './seed-demo-lots';
import { addMarkets } from './seed-demo-markets';
import { orderSteps } from './seed-demo-orders';
import { addReturns } from './seed-demo-returns';
import { readBackStock } from './seed-demo-stock';
import {
  addTeam,
  daysAgo,
  describeTeam,
  FOUNDED_DAYS_AGO,
  startOf,
} from './seed-demo-team';
import { addTeamWork } from './seed-demo-team-work';
import { addVariety, daysFromNow, DEMO_TIME_ZONE } from './seed-demo-variety';
import { runInTenantContext } from './tenant-context';

/**
 * One product, made once, through the same services the API calls, a range
 * of others around it for the screens (seed-demo-variety.ts), and a team of
 * nine doing the rest of the app's work, with the history each step leaves
 * (seed-demo-team.ts, seed-demo-team-work.ts, seed-demo-audit.ts,
 * seed-demo-orders.ts), and the items sorted into categories, in the
 * organization's own language (seed-demo-categories.ts).
 *
 * Not part of `seed`, deliberately. That one runs on every deploy, production
 * included, and its job is the permission vocabulary — demo products written
 * there would reach production on the next push and never leave. This is a
 * separate command nobody wires into a build.
 *
 * Through the services rather than raw inserts, so it exercises the validation
 * the UI does: a recipe that scales, a lot-tracked component issued by lot, a
 * consumption over plan that tops up. That makes it a smoke test as much as a
 * fixture — if this script runs clean against an empty database, the make-it
 * path works end to end.
 *
 * Usage, from `server/`:
 *
 *     npm run seed:demo
 *     npm run seed:demo -- someone@example.com
 *
 * With no argument it registers a fresh account and organization — through
 * AuthService, as the Register page does — and prints how to sign in. Every
 * run gets its own organization, so nothing collides and there is nothing to
 * clean up first.
 *
 * With an email, it seeds that existing account's organization instead, and
 * refuses up front if the demo is already there, rather than failing partway
 * on the first duplicate. It refuses an account that is not an Owner there
 * too: the team's work gives the account the Owner's steps, and History
 * would show them as its own.
 */

/** Fixed rather than random, so a demo account can always be signed into. */
const DEMO_PASSWORD = 'demo-password-2026';

/**
 * The demo's square logo (ADR-060, amended): a leaf in a circle, in the
 * default accent, since the demo sets no colour of its own. Drawn here
 * rather than kept as a file; an SVG has no least size, and the server
 * draws it again at each size it keeps.
 */
const SQUARE_LOGO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">' +
    '<circle cx="32" cy="32" r="31" fill="#5546B8"/>' +
    '<path d="M19 45Q17 18 45 19Q46 47 19 45Z" fill="#FFF"/>' +
    '<path d="M14 50L21 43" stroke="#FFF" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M22 42L38 26" stroke="#5546B8" stroke-width="2" stroke-linecap="round"/>' +
    '</svg>',
);

/**
 * The demo's What we do (ADR-091), in the organization's own words, so in
 * its document language: what Home shows under the date, and a newcomer's
 * welcome too.
 */
const WHAT_WE_DO: Record<Locale, string> = {
  en: 'We import and distribute natural health products.',
  'fr-CA': 'Nous importons et distribuons des produits de santé naturels.',
  'zh-Hans': '我们进口并经销天然保健品。',
};

async function seedDemo(): Promise<void> {
  const logger = new Logger('SeedDemo');

  // ../.env reaches process.env only once AppModule's config has loaded,
  // so a NODE_ENV set there is read too.
  await ConfigModule.envVariablesLoaded;
  if (process.env.NODE_ENV === 'production') {
    logger.error('Refusing to write demo data to a production database');
    process.exitCode = 1;
    return;
  }

  const requested = process.argv[2]?.trim().toLowerCase();

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'warn', 'error'],
  });

  try {
    const db = app.get<Database>(UNSAFE_GLOBAL_DB);

    // On the database's clock, which stamps every row: the opening history
    // covers only what this run made (seed-demo-audit.ts). A raw query
    // returns the timestamp as Postgres wrote it, to the microsecond.
    const started = await db.execute(sql`select now() as now`);
    const [{ now: startedAt }] = started.rows as { now: string }[];

    const account = requested
      ? await existingAccount(db, requested)
      : await freshAccount(app.get(AuthService), db);

    if (!account) {
      logger.error(
        `No account for ${requested} — register it, or run without an email`,
      );
      process.exitCode = 1;
      return;
    }

    if (!account.isOwner) {
      logger.error(
        `${account.email} has the ${account.role} role, not Owner, in its organization. The demo gives this account the Owner's steps (exchange rates, price lists, issuing invoices): run it with an Owner's email, or without one.`,
      );
      process.exitCode = 1;
      return;
    }

    /**
     * Checked before anything is written. Each step would refuse a duplicate
     * on its own, but the first refusal would come after nothing — or, with a
     * different order of steps, after something — and a clear "already there"
     * is worth one query.
     */
    const [seeded] = await db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.organizationId, account.organizationId),
          eq(productVariants.sku, 'FOCUS-60CT'),
        ),
      );

    if (seeded) {
      logger.error(
        `${account.email}'s organization already has the demo. Run without an email for a fresh one.`,
      );
      process.exitCode = 1;
      return;
    }

    const email = account.email;

    const products = app.get(ProductsService);
    const locations = app.get(LocationsService);
    const licences = app.get(ProductLicencesService);
    const partners = app.get(PartnersService);
    const boms = app.get(BomsService);
    const runs = app.get(ProductionOrdersService);
    const execution = app.get(ProductionExecutionService);
    const closing = app.get(ProductionCloseService);
    const stock = app.get(StockService);
    const organization = app.get(OrganizationsService);
    const files = app.get(FilesService);
    const partnerAddresses = app.get(PartnerAddressesService);
    const taxCodes = app.get(TaxCodesService);
    const invoiceDrafts = app.get(InvoiceDraftsService);
    const invoiceIssuing = app.get(InvoiceIssuingService);
    const priceLists = app.get(PriceListsService);
    const rmas = app.get(ReturnAuthorizationsService);
    const creditNotes = app.get(CreditNotesService);
    const exchangeRates = app.get(ExchangeRatesService);

    // Every service below resolves its tenant from here, the same way a
    // request does through the auth guard (ADR-003).
    await runInTenantContext(
      { userId: account.userId, organizationId: account.organizationId },
      async () => {
        const actor = account.userId;

        // Each step on an order written to its History as it happens, as
        // its route would (#222); the rest of what the Owner makes gets its
        // created entry at the end (seed-demo-audit.ts).
        const audited = auditor(app);
        const ordering = orderSteps(app, audited, actor);

        // Stock is valued in the base currency from the first receipt
        // (ADR-048). Set only if empty, like the tax number below: an
        // existing organization's choice must survive.
        const {
          baseCurrency,
          squareLogoFileId,
          whatWeDo,
          documentLanguage,
          timeZone,
        } = await organization.get();
        if (!baseCurrency) await organization.update({ baseCurrency: 'CAD' });
        // Vancouver, while the zone is still UTC, the default.
        if (timeZone === 'UTC') {
          await organization.update({ timeZone: DEMO_TIME_ZONE });
        }
        if (!whatWeDo) {
          await organization.update({ whatWeDo: WHAT_WE_DO[documentLanguage] });
        }

        // A square logo and no main logo, so the rail's top shows it beside
        // the name and the folded plate shows it alone. Uploaded and saved
        // as Branding does both; only if it has none, as above.
        if (!squareLogoFileId) {
          const mark = await files.upload(
            'square_logo',
            {
              buffer: SQUARE_LOGO,
              originalname: 'square-logo.svg',
              size: SQUARE_LOGO.length,
            },
            actor,
          );
          await organization.update({ squareLogoFileId: mark.id });
        }

        // An NPN: issued on a date, and valid while the product is marketed
        // and compliant, so no expiry. Leaving it blank is the realistic
        // shape, not an omission.
        const licence = await licences.create({
          number: '80012345',
          authority: 'Health Canada',
          issuedAt: daysFromNow(-400),
          notes: 'Demo data — not a real registration',
        });

        // One that does expire, so the Licences page shows the warning state
        // rather than a column of "Current". Not put on a recipe: it stands
        // in for an export certificate, which is paperwork beside the
        // product, not the registration it is made under.
        await licences.create({
          number: 'EXP-2026-0412',
          authority: 'CFIA export certificate',
          issuedAt: daysFromNow(-335),
          expiresAt: daysFromNow(30),
          notes: 'Demo data — shows how an expiring registration reads',
        });

        const site = await locations.create({ type: 'site', name: 'Main' });
        const shelf = await locations.create({
          type: 'bin',
          name: 'Shelf',
          code: 'SHELF',
          parentId: site.id,
        });
        const blending = await locations.create({
          type: 'bin',
          name: 'Blending room',
          code: 'BLENDING',
          parentId: site.id,
        });

        /**
         * Two bins that hold stock nobody may send (ADR-042): retained
         * samples of each finished lot, which GMP requires for supplements,
         * and returns waiting to be checked. Marked unavailable once made,
         * since that is a separate edit in the UI too.
         */
        const retention = await locations.create({
          type: 'bin',
          name: 'Retention',
          code: 'RETAIN',
          parentId: site.id,
        });
        await locations.update(retention.id, { isAvailable: false });

        const returnsBin = await locations.create({
          type: 'bin',
          name: 'Returns',
          code: 'RETURNS',
          parentId: site.id,
        });
        await locations.update(returnsBin.id, { isAvailable: false });

        const finished = await products.create({
          type: 'good',
          name: 'Focus 60ct',
          variant: {
            sku: 'FOCUS-60CT',
            unitOfMeasure: 'each',
            tracksLots: true,
          },
        });

        const blend = await products.create({
          type: 'material',
          name: 'Focus blend',
          variant: {
            sku: 'BLEND-FOCUS',
            unitOfMeasure: 'kg',
            tracksLots: true,
          },
        });

        const bottle = await products.create({
          type: 'packaging',
          name: '60ct bottle',
          variant: { sku: 'BOTTLE-60', unitOfMeasure: 'each' },
        });

        const supplier = await partners.create({
          name: 'Cascade Botanicals',
          code: 'CASC',
        });
        // Where its goods go back to: the supplier return's paper prints it
        // under To (ADR-098, R7).
        await partnerAddresses.create(supplier.id, {
          label: 'Returns dock',
          line1: '4180 Still Creek Dr',
          city: 'Burnaby',
          region: 'BC',
          postalCode: 'V5C 6C6',
          country: 'CA',
          isDefault: true,
        });

        // Bought, confirmed, received into a lot: the state a run starts from.
        const order = await ordering.create({
          partnerId: supplier.id,
          direction: 'purchase',
          reference: 'PO-DEMO-1',
          lines: [
            {
              variantId: blend.variants[0].id,
              quantityOrdered: '50',
              unitPrice: '38.0000',
              currency: 'CAD',
            },
          ],
        });

        await ordering.setStatus(order.id, 'confirmed');

        await ordering.receive(order.id, order.lines[0].id, {
          toLocationId: shelf.id,
          quantity: '50',
          lot: { code: 'BF-2609', expiresAt: daysFromNow(365) },
        });

        const recipe = await boms.create({
          outputVariantId: finished.variants[0].id,
          outputQuantity: '1000',
          licenceId: licence.id,
          lines: [
            { componentVariantId: blend.variants[0].id, quantity: '30' },
            {
              componentVariantId: bottle.variants[0].id,
              quantity: '1000',
              supplyType: 'external',
            },
          ],
        });

        await boms.promote(recipe.id);

        const run = await runs.create({
          outputVariantId: finished.variants[0].id,
          bomId: recipe.id,
          locationId: blending.id,
          quantityPlanned: '1000',
          reference: 'FOC-2609-01',
        });

        // Earliest expiry first picks BF-2609 — the only lot there (ADR-039).
        await execution.release(run.id, { sourceLocationId: shelf.id }, actor);

        // Dated by BF-2609, the lot it is made from: a batch never expires
        // after its lots (ADR-032 amended, #331).
        await execution.recordOutput(
          run.id,
          {
            quantity: '980',
            lot: { code: 'FOC-2609-01', expiresAt: daysFromNow(365) },
          },
          actor,
        );

        const detail = await runs.findDetail(run.id);
        const blendLine = detail.lines.find(
          (line) => line.componentVariantId === blend.variants[0].id,
        );

        if (!blendLine) throw new Error('The run has no blend line to close');

        // Over plan on purpose: tops up 4 kg from the shelf and trips the
        // variance flag, so the notification path is exercised too.
        const closed = await closing.close(
          run.id,
          { lines: [{ lineId: blendLine.id, quantityConsumed: '34' }] },
          actor,
        );

        // Sold and shipped from the batch just made, so the demo covers the
        // sell side too — and the recall trail runs both ways: ingredient lot
        // BF-2609 into batch FOC-2609-01, and that batch out to a customer.
        const customer = await partners.create({
          name: 'Northside Pharmacy',
          code: 'NORTH',
        });

        const sale = await ordering.create({
          partnerId: customer.id,
          direction: 'sale',
          reference: 'SO-DEMO-1',
          // Due two days ago, so Home's To ship card shows a late chip.
          expectedAt: daysFromNow(-2),
          lines: [
            {
              variantId: finished.variants[0].id,
              quantityOrdered: '600',
              unitPrice: '24.9900',
              currency: 'CAD',
            },
          ],
        });

        await ordering.setStatus(sale.id, 'confirmed');

        // Part of it, on purpose: 400 of 600 leaves the rest outstanding, so
        // the order page shows a partial shipment and the Ship button stays.
        const shipment = await ordering.ship(sale.id, {
          fromLocationId: blending.id,
          carrier: 'Canada Post',
          trackingNumber: 'DEMO123456789CA',
          lines: [{ lineId: sale.lines[0].id, quantity: '400' }],
        });

        /**
         * That shipment, invoiced and issued (ADR-046): 400 × 24.99 is
         * 9,996.00, and GST at 5% brings it to 10,495.80.
         *
         * What issuing needs comes first. The registered address and tax
         * number are set only if empty, because with an email this seeds an
         * existing organization, and its real details must survive. Tax
         * codes are reused by name for the same reason; the two-tax code and
         * Exempt are there so the Tax codes page has each shape to show.
         */
        const profile = await organization.get();

        if (!profile.taxRegistrationNumber) {
          await organization.update({
            taxRegistrationNumber: '123456789 RT0001',
          });
        }

        if (!profile.address) {
          await organization.setAddress({
            line1: '100 Demo Way',
            city: 'Vancouver',
            region: 'BC',
            postalCode: 'V6B 1A1',
            country: 'CA',
          });
        }

        await partnerAddresses.create(customer.id, {
          label: 'Accounts payable',
          line1: '12 Harbour Rd',
          city: 'Victoria',
          region: 'BC',
          postalCode: 'V8W 1A1',
          country: 'CA',
          isBilling: true,
          isDefault: true,
        });

        const existingCodes = await taxCodes.list();

        async function taxCode(
          name: string,
          components: { name: string; rate: string }[],
        ) {
          return (
            existingCodes.find((code) => code.name === name) ??
            (await taxCodes.create({ name, components }))
          );
        }

        const gst = await taxCode('GST', [{ name: 'GST', rate: '5' }]);
        await taxCode('GST + PST (BC)', [
          { name: 'GST', rate: '5' },
          { name: 'PST', rate: '7' },
        ]);
        const exempt = await taxCode('Exempt', []);

        const draft = await invoiceDrafts.createDraft(
          { shipmentId: shipment.id, taxCodeId: gst.id },
          actor,
        );

        await invoiceDrafts.update(draft.id, { dueDate: daysFromNow(30) });

        // The UTC day, which is fine for demo data; the app itself sends
        // the person's own calendar day.
        const invoice = await invoiceIssuing.issue(
          draft.id,
          { invoiceDate: daysFromNow(0) },
          actor,
        );

        const [batch] = await db
          .select({ id: lots.id })
          .from(lots)
          .where(
            and(
              eq(lots.organizationId, account.organizationId),
              eq(lots.code, 'FOC-2609-01'),
            ),
          );

        // Retained: still ours, never sendable (ADR-042).
        await stock.record(
          {
            variantId: finished.variants[0].id,
            lotId: batch.id,
            fromLocationId: blending.id,
            toLocationId: retention.id,
            quantity: '4',
            reason: 'transfer',
            note: 'Retention samples, lot FOC-2609-01',
          },
          actor,
        );

        // A hand-out to a prospect, recorded so a recall finds it (ADR-042).
        const prospect = await partners.create({
          name: 'Prospect Health Foods',
          code: 'PROSPECT',
        });

        await stock.record(
          {
            variantId: finished.variants[0].id,
            lotId: batch.id,
            fromLocationId: blending.id,
            quantity: '2',
            reason: 'sample',
            recipientPartnerId: prospect.id,
            note: 'Trade show',
          },
          actor,
        );

        // Some of the first shipment comes back, into the bin that checks it
        // before anything goes out again (ADR-043).
        await ordering.receiveReturn(sale.id, {
          toLocationId: returnsBin.id,
          reason: 'damaged',
          note: 'Crushed in transit, carton of 5',
          lines: [
            {
              lineId: sale.lines[0].id,
              lots: [{ lotId: batch.id, quantity: '5' }],
            },
          ],
        });

        /**
         * Two more bottles turned up cracked, and this time the customer
         * called first: an RMA resolved as credit (ADR-047), the goods
         * received against it, and a credit note off the invoice for them.
         */
        const rma = await rmas.create(
          {
            orderId: sale.id,
            invoiceId: invoice.id,
            reason: 'Cracked bottles',
            lines: [
              { lineId: sale.lines[0].id, quantity: '2', resolution: 'credit' },
            ],
          },
          actor,
        );

        await ordering.receiveReturn(sale.id, {
          toLocationId: returnsBin.id,
          returnAuthorizationId: rma.id,
          reason: 'damaged',
          lines: [
            {
              lineId: sale.lines[0].id,
              lots: [{ lotId: batch.id, quantity: '2' }],
            },
          ],
        });

        const creditNote = await creditNotes.issue(
          invoice.id,
          {
            reason: `Cracked bottles, returned under ${rma.number}`,
            creditDate: daysFromNow(0),
            lines: [
              {
                invoiceLineId: draft.lines[0].id,
                quantity: '2',
                returnAuthorizationLineId: rma.lines[0].id,
              },
            ],
          },
          actor,
        );

        // Picked against the wrong order and voided before the van left
        // (ADR-041): it stays on the record as voided, and the stock is back.
        const mistaken = await ordering.ship(sale.id, {
          fromLocationId: blending.id,
          lines: [{ lineId: sale.lines[0].id, quantity: '100' }],
        });

        await ordering.voidShipment(sale.id, mistaken.id, {
          reason: 'Picked against the wrong order',
        });

        /**
         * A second supplier who prices in US dollars. The purchase keeps the
         * supplier's currency on its line (ADR-035); receiving it values the
         * lot in the base currency at the day's rate (ADR-048), so the rate
         * is set first.
         */
        await exchangeRates.set({
          currency: 'USD',
          rateDate: daysFromNow(0),
          rate: '1.3700',
        });

        /**
         * Languages (ADR-054): the same product sold to a Quebec pharmacy
         * whose documents print in French and English, and to a Chinese
         * one whose print in Chinese alone. Its name is given in both
         * languages, so each invoice prints the customer's, and the Quebec
         * one shows both names on a line. Shipped before SO-DEMO-2 holds
         * its stock, from what the run made.
         */
        await products.setTranslations(finished.id, {
          translations: [
            { locale: 'fr-CA', name: 'Focus, 60 capsules' },
            { locale: 'zh-Hans', name: '专注胶囊 60 粒' },
          ],
        });

        // Quebec charges QST beside GST: 9.975 prints as 9,975 % in French.
        const gstQst = await taxCode('GST + QST (QC)', [
          { name: 'GST', rate: '5' },
          { name: 'QST', rate: '9.975' },
        ]);

        async function soldAndInvoiced(
          customerId: string,
          reference: string,
          quantity: string,
          taxCodeId: string,
        ) {
          const order = await ordering.create({
            partnerId: customerId,
            direction: 'sale',
            reference,
            lines: [
              {
                variantId: finished.variants[0].id,
                quantityOrdered: quantity,
                unitPrice: '24.9900',
                currency: 'CAD',
              },
            ],
          });
          await ordering.setStatus(order.id, 'confirmed');

          const shipped = await ordering.ship(order.id, {
            fromLocationId: blending.id,
            carrier: 'Canada Post',
            lines: [{ lineId: order.lines[0].id, quantity }],
          });

          const bill = await invoiceDrafts.createDraft(
            { shipmentId: shipped.id, taxCodeId },
            actor,
          );
          await invoiceDrafts.update(bill.id, { dueDate: daysFromNow(30) });

          return invoiceIssuing.issue(
            bill.id,
            { invoiceDate: daysFromNow(0) },
            actor,
          );
        }

        const quebec = await partners.create({
          name: 'Pharmacie Saint-Laurent',
          code: 'QUEBEC',
          documentLanguage: 'fr-CA',
          documentSecondLanguage: 'en',
        });
        await partnerAddresses.create(quebec.id, {
          label: 'Comptes fournisseurs',
          line1: '1200, rue Sainte-Catherine Ouest',
          city: 'Montréal',
          region: 'QC',
          postalCode: 'H3B 1K9',
          country: 'CA',
          isBilling: true,
          isDefault: true,
        });
        const quebecInvoice = await soldAndInvoiced(
          quebec.id,
          'SO-DEMO-QC',
          '24',
          gstQst.id,
        );

        const chinese = await partners.create({
          name: '明德药房',
          code: 'MINGDE',
          documentLanguage: 'zh-Hans',
        });
        await partnerAddresses.create(chinese.id, {
          line1: '8171 Ackroyd Rd, Unit 210',
          city: 'Richmond',
          region: 'BC',
          postalCode: 'V6X 3K1',
          country: 'CA',
          isBilling: true,
          isDefault: true,
        });
        const chineseInvoice = await soldAndInvoiced(
          chinese.id,
          'SO-DEMO-ZH',
          '12',
          gst.id,
        );

        const usSupplier = await partners.create({
          name: 'Pacific Extracts',
          code: 'PACX',
        });

        const usPurchase = await ordering.create({
          partnerId: usSupplier.id,
          direction: 'purchase',
          reference: 'PO-DEMO-2',
          lines: [
            {
              variantId: blend.variants[0].id,
              quantityOrdered: '20',
              unitPrice: '27.5000',
              currency: 'USD',
            },
          ],
        });

        await ordering.setStatus(usPurchase.id, 'confirmed');

        await ordering.receive(usPurchase.id, usPurchase.lines[0].id, {
          toLocationId: shelf.id,
          quantity: '20',
          lot: { code: 'BF-2610', expiresAt: daysFromNow(400) },
        });

        /**
         * A wholesale list, as the organization's default for customers with
         * none of their own (ADR-049). The second sale below is added without
         * a price and takes it from here, so the order page shows a line
         * "from Wholesale CAD" beside the first sale's typed prices.
         */
        const wholesale = await priceLists.create({
          name: 'Wholesale CAD',
          direction: 'sale',
          currency: 'CAD',
        });

        await priceLists.setItem(wholesale.id, finished.variants[0].id, {
          unitPrice: '24.9900',
        });

        await organization.update({ defaultSalePriceListId: wholesale.id });

        /**
         * A second customer wants more than is free. Confirmed anyway: it
         * holds what exists after the first order's claim, and the rest shows
         * as a backorder (ADR-045) — so Inventory's "Promised to customers"
         * and the order page both have something to show.
         */
        const secondCustomer = await partners.create({
          name: 'Harbour Health',
          code: 'HARBOUR',
        });

        const second = await ordering.create({
          partnerId: secondCustomer.id,
          direction: 'sale',
          reference: 'SO-DEMO-2',
          // Due next week: a due date beside the late one on Home.
          expectedAt: daysFromNow(5),
          // For whoever picks it (ADR-097, R7): on its page, in Ship and at
          // the top of the pick list printed below.
          pickingNote:
            'Pallet jack by the Shelf. The Blending room is locked after 4 pm: ask the shift lead for the key.',
          lines: [
            {
              variantId: finished.variants[0].id,
              quantityOrdered: '500',
            },
          ],
        });

        await ordering.setStatus(second.id, 'confirmed');

        /**
         * SO-DEMO-2 as Ship's boards draw it (ADR-097, R5): its stock on
         * two places of Main, 300 of FOC-2609-01 put away on the Shelf and
         * 238 left in the Blending room, and beside them 38 of an older
         * batch, FOC-2510-01, 35 days past its date. Ship from offers Main
         * as a whole site first, 338 of the 500 able to ship, 162 held for
         * SO-DEMO-1 and 38 expired, then each place; the expired batch is
         * never taken (R1). It moves nothing a hold reads.
         */
        await stock.record(
          {
            variantId: finished.variants[0].id,
            lotId: batch.id,
            fromLocationId: blending.id,
            toLocationId: shelf.id,
            quantity: '300',
            reason: 'transfer',
            note: 'Put away for picking, lot FOC-2609-01',
          },
          actor,
        );
        await stock.record(
          {
            variantId: finished.variants[0].id,
            toLocationId: blending.id,
            quantity: '38',
            reason: 'receipt',
            lot: { code: 'FOC-2510-01', expiresAt: daysFromNow(-35) },
            note: 'An older batch, found at the back of the Blending room',
          },
          actor,
        );

        /**
         * The older batch costed, as a person would when they found it, so
         * Stock value does not list it as waiting for one and it is the
         * date, not a missing cost, that keeps it off the shelf. Below the
         * newer batch's 1.318367 a bottle.
         */
        const costs = app.get(CostsService);
        const unpriced = (await costs.needsCost({ limit: 100 }, 'en')).entries
          .filter((entry) => entry.lotCode === 'FOC-2510-01')
          .at(0);
        if (!unpriced) {
          throw new Error(
            'The older batch FOC-2510-01 is not waiting for a cost',
          );
        }
        await audited(
          actor,
          {
            action: AUDIT_ACTIONS.STOCK_VALUATION_COST_SET,
            type: 'stock_valuation',
            id: unpriced.id,
            body: { unitPrice: '1.2000', currency: 'CAD' },
            fields: ['unitPrice', 'currency', 'exchangeRate'],
          },
          () =>
            costs.setCost(
              unpriced.id,
              { unitPrice: '1.2000', currency: 'CAD' },
              actor,
            ),
        );

        /**
         * Its pick list, printed from the whole site (ADR-097, R6): the
         * first print, listing what can ship now, the 338 on both shelves
         * and never the expired batch, which Ship then follows (R8). Last
         * of the stock steps, since a print lists the shelves as they are.
         */
        const printed = await ordering.printPickList(second.id, {
          fromLocationId: site.id,
        });
        if (printed.number !== 1) {
          throw new Error('SO-DEMO-2 has no printed pick list');
        }

        /**
         * Breadth for the screens: a fuller catalogue, a run in progress, an
         * order in every status and an invoice in draft. Last, and on items
         * of its own, so every figure above stays what the manual checks
         * say.
         */
        const variety = await addVariety(app, audited, {
          actorId: actor,
          siteId: site.id,
          shelfId: shelf.id,
          blendingId: blending.id,
          supplierId: supplier.id,
          usSupplierId: usSupplier.id,
          customerId: customer.id,
          secondCustomerId: secondCustomer.id,
          gstId: gst.id,
        });

        // What the Owner would have opened by now, SO-DEMO-1 last, so Home
        // shows Recently opened and Customise Home's switch has something
        // to turn off, with no record opened first (ADR-081).
        const recent = app.get(RecentService);
        await recent.record(actor, 'product', finished.id);
        await recent.record(actor, 'order', sale.id);

        logger.log(
          `Demo data written for ${email}: run FOC-2609-01 closed with ${closed.variances.length} line variance(s); SO-DEMO-1 shipped 400 of 600, invoiced as ${invoice.number}, with 5 returned, ${rma.number} received and credited as ${creditNote.number}, and a shipment of 100 voided; 4 retained, 2 sampled; PO-DEMO-2 bought in USD at 1.37; SO-DEMO-2 confirmed for 500 and partly backordered; ${quebecInvoice.number} printing in French and English for Pharmacie Saint-Laurent, ${chineseInvoice.number} in Chinese for 明德药房`,
        );
        logger.log(variety);

        /**
         * History: a creation entry for what the Owner made above with none
         * yet, its orders having written theirs as they went, then the
         * team, then their work, each step written to the audit log as its
         * route would. Last, like the variety, and on items of their own.
         */
        const opened = await recordOpeningHistory(
          db,
          audited,
          account.organizationId,
          actor,
          startedAt,
        );
        const team = await addTeam(app, db, audited, account, DEMO_PASSWORD);
        const teamWork = await addTeamWork(app, db, audited, account, team, {
          siteId: site.id,
          shelfId: shelf.id,
          supplierId: supplier.id,
          usSupplierId: usSupplier.id,
          customerId: customer.id,
          quebecId: quebec.id,
          chineseId: chinese.id,
          gstId: gst.id,
          exemptId: exempt.id,
        });

        // Items sorted into categories (ADR-092), on the items above and
        // one of its own, last of all so no figure above moves.
        const sorted = await addCategories(
          app,
          db,
          audited,
          { userId: actor, organizationId: account.organizationId },
          team,
          documentLanguage,
        );

        // One product for two markets (ADR-092's review), on items of its
        // own, after every figure above.
        const markets = await addMarkets(app, db, {
          userId: actor,
          organizationId: account.organizationId,
        });

        // A code to start tracking lots for, and lots with details to add,
        // a supplier's lot, a receipt of each reason and stock moved
        // between lots (ADR-094), on items of their own, after every
        // figure above. Read back as the screens read it.
        const lotStates = await addLots(
          app,
          db,
          audited,
          account.organizationId,
          {
            actorId: actor,
            shelfId: shelf.id,
            blendingId: blending.id,
            supplierId: supplier.id,
            customerId: customer.id,
            secondCustomerId: secondCustomer.id,
          },
        );

        // Goods sent back to a supplier (ADR-098): a return open, one
        // waiting for the supplier and one closed with a credit that
        // differs, and a purchase with four tracked lines still to receive
        // (#712), on items of their own, after every figure above.
        const returnStates = await addReturns(app, db, audited, {
          actorId: actor,
          shelfId: shelf.id,
          blendingId: blending.id,
          supplierId: supplier.id,
        });

        // Goods with another party (ADR-099): lent records in every state,
        // one late and partly back, and borrowed ones, one late, on items
        // of their own, after every figure above; before the read-back
        // below, which walks every holder's place.
        const loanStates = await addLoans(app, db, audited, {
          actorId: actor,
          organizationId: account.organizationId,
          siteId: site.id,
          shelfId: shelf.id,
          blendingId: blending.id,
          supplierId: supplier.id,
          customerId: customer.id,
          secondCustomerId: secondCustomer.id,
        });

        // Goods on consignment (ADR-099, amended): four records at two
        // stores, one late and partly sold, on items of their own, after
        // every figure above; before the read-back below, which walks every
        // holder's place.
        const consignmentStates = await addConsignment(app, db, audited, {
          actorId: actor,
          organizationId: account.organizationId,
          siteId: site.id,
          shelfId: shelf.id,
          supplierId: supplier.id,
        });

        // Count sheets (ADR-101, R13): one submitted, one to review and
        // one counting, on items and shelves of their own, after every
        // figure above.
        const countStates = await addCountSheets(app, audited, {
          actorId: actor,
          siteId: site.id,
          supplierId: supplier.id,
        });

        // What Inventory's screens read (ADR-093), read back through its
        // own reads, so a step above that stops making one fails the seed.
        const stockStates = await readBackStock(
          app,
          db,
          account.organizationId,
        );

        logger.log(`History opened with ${opened} records, by the Owner`);
        logger.log(teamWork);
        logger.log(stockStates);
        logger.log(sorted);
        logger.log(markets);
        logger.log(lotStates);
        logger.log(returnStates);
        logger.log(loanStates);
        logger.log(consignmentStates);
        logger.log(countStates);
        logger.log(describeTeam(team, DEMO_PASSWORD));
      },
    );

    // Last, the codes' kept facts (ADR-095, R14): every code's row worked
    // out once more by the one rule, and the organization marked filled, so
    // Stock's counts, Home and Reorder read them, whether the account is
    // this run's own or an older one the saves above found not yet filled.
    const kept = await fillOrganization(db, account.organizationId);
    if (!kept.filled) {
      throw new Error(
        'The fill of the codes’ kept facts was set back while it ran: run npm run code-facts:fill -- <organization id>',
      );
    }
    logger.log(`Kept facts filled for ${kept.codes} codes`);
  } finally {
    await app.close();
  }
}

interface DemoAccount {
  userId: string;
  organizationId: string;
  email: string;
  /** The account's role in that organization, by name. */
  role: string;
  /** Whether it is an Owner there, by the one rule for it (ADR-080). */
  isOwner: boolean;
}

async function existingAccount(
  db: Database,
  email: string,
): Promise<DemoAccount | undefined> {
  const [row] = await db
    .select({
      userId: users.id,
      organizationId: memberships.organizationId,
      membershipId: memberships.id,
      isOwner: holdsOwner(memberships.id),
    })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .where(eq(users.email, email));
  if (!row) return undefined;

  const held = await rolesOfMember(db, row.membershipId);
  return {
    userId: row.userId,
    organizationId: row.organizationId,
    email,
    role: held.map((role) => role.name).join(', '),
    isOwner: row.isOwner,
  };
}

/**
 * A new account and organization, registered exactly as the Register page
 * does it — user, organization and Owner membership in one transaction
 * (ADR-004) — so the demo is signed into like any real account. The email is
 * stamped with the time, so every run is its own organization. Verified, as
 * nobody reads an example.com inbox, so Invite works at once (ADR-077).
 */
async function freshAccount(
  auth: AuthService,
  db: Database,
): Promise<DemoAccount> {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .slice(0, 15);

  const email = `demo-${stamp}@example.com`;

  // From a browser on this machine, as the Register page would send it, so
  // Your devices knows the demo's own session and its account's opening.
  const { user } = await auth.register(
    {
      email,
      password: DEMO_PASSWORD,
      name: 'Demo Owner',
      organizationName: `Demo ${stamp}`,
    },
    {
      ip: '127.0.0.1',
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    },
  );

  if (!user.organizationId) {
    throw new Error('Registration created no organization');
  }
  // Started a while ago, so the demo reads as settled: no welcome for its
  // Owner (ADR-079). The organization and its first membership begin at
  // the same moment, as registering makes them, which is what makes the
  // Owner its founder. Its items are named in no language yet, as every
  // organization from before: registering gave it English, and nobody
  // chose it, so choosing it can be walked from the demo (#531). Written
  // here, since no route sets it back to not set.
  const founded = daysAgo(FOUNDED_DAYS_AGO);
  await db
    .update(organizations)
    .set({ createdAt: founded, productNameLanguage: null })
    .where(eq(organizations.id, user.organizationId));
  await db
    .update(memberships)
    .set({ createdAt: founded })
    .where(eq(memberships.userId, user.id));

  // Confirmed from the start, as the membership began (ADR-079): the
  // welcome lists Confirm your email address only for whoever joined
  // unconfirmed.
  await db
    .update(users)
    .set({ emailVerifiedAt: startOf(user.id) })
    .where(eq(users.id, user.id));

  new Logger('SeedDemo').log(
    `Registered ${email} — sign in with password ${DEMO_PASSWORD}`,
  );

  return {
    userId: user.id,
    organizationId: user.organizationId,
    email,
    role: SYSTEM_ROLES.OWNER,
    isOwner: true,
  };
}

void seedDemo();
