import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import {
  addresses,
  codeFactFills,
  organizations,
  stockValuations,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import {
  recordContext,
  recordPrevious,
  recordUnchanged,
} from '../audit/audit-context';
import { FilesService } from '../files/files.service';
import { normalizeHex, safeAccent } from './accent';
import { assertLanguagePair } from './document-languages';
import type { OrganizationAddressDto } from './dto/organization-address.dto';
import type { OrganizationProfile } from './dto/organization-response.dto';
import type { UpdateOrganizationDto } from './dto/update-organization.dto';
import { lastExportOf } from './last-export';
import { PriceListChecks } from './price-list-checks';
import { registeredAddress } from './registered-address';
import { TimeZoneChanges } from './time-zone-changes';

/**
 * The organization's settings, as `get` returns them and `update` reads them
 * before changing them: one list, so a new setting is added in one place
 * (#282). `recordPrevious` keeps its own, which leaves What we do out by
 * name, since free text stays out of the log (ADR-018).
 */
const SETTINGS_COLUMNS = {
  name: organizations.name,
  taxRegistrationNumber: organizations.taxRegistrationNumber,
  whatWeDo: organizations.whatWeDo,
  baseCurrency: organizations.baseCurrency,
  defaultSalePriceListId: organizations.defaultSalePriceListId,
  licenceNotInForcePolicy: organizations.licenceNotInForcePolicy,
  licenceExpiredPolicy: organizations.licenceExpiredPolicy,
  licenceRequired: organizations.licenceRequired,
  shipNeedsPickList: organizations.shipNeedsPickList,
  shipNeedsSecondCheck: organizations.shipNeedsSecondCheck,
  shipBackNeedsSupplierReturnNumber:
    organizations.shipBackNeedsSupplierReturnNumber,
  countSheetNeedsSecondPerson: organizations.countSheetNeedsSecondPerson,
  // As a person writes it, "2" and not "2.00", for the log too.
  countSheetTolerancePercent: sql<
    string | null
  >`trim_scale(${organizations.countSheetTolerancePercent})::text`,
  documentLanguage: organizations.documentLanguage,
  documentSecondLanguage: organizations.documentSecondLanguage,
  requiredNameLanguages: organizations.requiredNameLanguages,
  productNameLanguage: organizations.productNameLanguage,
  logoFileId: organizations.logoFileId,
  squareLogoFileId: organizations.squareLogoFileId,
  accentColor: organizations.accentColor,
  rail: organizations.rail,
  logoOnDocuments: organizations.logoOnDocuments,
  paperSize: organizations.paperSize,
  timeZone: organizations.timeZone,
  expiryWarningDays: organizations.expiryWarningDays,
  expiryCriticalDays: organizations.expiryCriticalDays,
  idleSignOutMinutes: organizations.idleSignOutMinutes,
  idleSignOutScope: organizations.idleSignOutScope,
};

/**
 * The current organization's own details (ADR-046), and the rules it chose
 * to work under, such as its licence policy at release (ADR-050).
 *
 * `organizations` is the tenant root and has no organization_id, so
 * TenantDb.select cannot scope it. Every read here goes through
 * TenantDb.transaction instead, which hands over the session's organization
 * id — the only row this service ever touches is that one.
 */
@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly files: FilesService,
    private readonly timeZoneChanges: TimeZoneChanges,
    private readonly priceListChecks: PriceListChecks,
  ) {}

  /**
   * With the last full export only for those who can take one (ADR-070,
   * amended): who downloaded everything is no one else's business.
   */
  async get(
    options: { withLastExport?: boolean } = {},
  ): Promise<OrganizationProfile> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const [organization] = await tx
        .select({
          id: organizations.id,
          slug: organizations.slug,
          ...SETTINGS_COLUMNS,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId));

      if (!organization)
        throw new NotFoundException(
          t({
            id: 'organizations.notFound',
            defaultMessage: 'No such organization',
          }),
        );

      const address = await registeredAddress(tx, organizationId);
      const lastExport = options.withLastExport
        ? await lastExportOf(tx, organizationId)
        : null;

      // The address's printed fields (ADR-068), not its row, which would
      // also send its owner and the flags the partners' addresses use.
      return {
        ...organization,
        address: address
          ? {
              line1: address.line1,
              line2: address.line2,
              city: address.city,
              region: address.region,
              postalCode: address.postalCode,
              country: address.country,
            }
          : null,
        lastExport,
      };
    });
  }

  async update(input: UpdateOrganizationDto) {
    // The organization whose time zone changed, told once the change commits.
    let zoneChanged: string | undefined;
    await this.tenantDb.transaction(async (tx, organizationId) => {
      const [existing] = await tx
        .select(SETTINGS_COLUMNS)
        .from(organizations)
        .where(eq(organizations.id, organizationId));

      if (!existing)
        throw new NotFoundException(
          t({
            id: 'organizations.notFound',
            defaultMessage: 'No such organization',
          }),
        );

      // The pair as it will stand, so one side sent alone is checked against
      // the other as stored (ADR-054).
      assertLanguagePair(
        input.documentLanguage ?? existing.documentLanguage,
        input.documentSecondLanguage !== undefined
          ? input.documentSecondLanguage
          : existing.documentSecondLanguage,
      );

      /**
       * The licence policy included: loosening it is the change an auditor
       * asks about first ("when did expired licences stop being refused, and
       * who did it?"), so the log keeps what it replaced.
       */
      recordPrevious({
        name: existing.name,
        taxRegistrationNumber: existing.taxRegistrationNumber,
        baseCurrency: existing.baseCurrency,
        defaultSalePriceListId: existing.defaultSalePriceListId,
        licenceNotInForcePolicy: existing.licenceNotInForcePolicy,
        licenceExpiredPolicy: existing.licenceExpiredPolicy,
        licenceRequired: existing.licenceRequired,
        shipNeedsPickList: existing.shipNeedsPickList,
        shipNeedsSecondCheck: existing.shipNeedsSecondCheck,
        shipBackNeedsSupplierReturnNumber:
          existing.shipBackNeedsSupplierReturnNumber,
        countSheetNeedsSecondPerson: existing.countSheetNeedsSecondPerson,
        countSheetTolerancePercent: existing.countSheetTolerancePercent,
        documentLanguage: existing.documentLanguage,
        documentSecondLanguage: existing.documentSecondLanguage,
        requiredNameLanguages: existing.requiredNameLanguages,
        logoFileId: existing.logoFileId,
        squareLogoFileId: existing.squareLogoFileId,
        accentColor: existing.accentColor,
        rail: existing.rail,
        logoOnDocuments: existing.logoOnDocuments,
        paperSize: existing.paperSize,
        timeZone: existing.timeZone,
        expiryWarningDays: existing.expiryWarningDays,
        expiryCriticalDays: existing.expiryCriticalDays,
        idleSignOutMinutes: existing.idleSignOutMinutes,
        idleSignOutScope: existing.idleSignOutScope,
      });

      // Empty clears it, as the tax number's does.
      const whatWeDo =
        input.whatWeDo === undefined ? undefined : input.whatWeDo || null;
      const changesWhatWeDo =
        whatWeDo !== undefined && whatWeDo !== existing.whatWeDo;

      /**
       * What we do is free text, so the log keeps that it was changed or
       * cleared, never what it says (ADR-018, ADR-091); a save of the same
       * words records nothing about it.
       */
      if (changesWhatWeDo) {
        recordContext({ whatWeDo: whatWeDo === null ? 'cleared' : 'changed' });
      }

      // The two expiry days as they will stand, one sent alone checked
      // against the other as stored (ADR-060).
      const warning = input.expiryWarningDays ?? existing.expiryWarningDays;
      const critical = input.expiryCriticalDays ?? existing.expiryCriticalDays;
      if (critical >= warning) {
        throw new BadRequestException(
          t({
            id: 'organizations.expiryDaysOrder',
            defaultMessage: 'Urgent must be fewer days than expiring soon',
          }),
        );
      }

      /**
       * A second person checks a shipment picked from a printed list, so
       * that switch stands only beside Ship needs a pick list (ADR-097,
       * R16, S33a): turned on alone, it is refused, saying to turn the
       * first on; the first turned off takes it off in the same write,
       * and the log says both, the first as sent, this one from and to.
       */
      const needsList = input.shipNeedsPickList ?? existing.shipNeedsPickList;
      if (input.shipNeedsSecondCheck === true && !needsList) {
        throw new BadRequestException(
          t({
            id: 'organizations.secondCheckNeedsList',
            defaultMessage:
              'A second person checks shipments only where Ship needs a pick list. Turn Ship needs a pick list on first.',
          }),
        );
      }
      const secondCheckOff =
        !needsList &&
        existing.shipNeedsSecondCheck &&
        input.shipNeedsSecondCheck === undefined;
      if (secondCheckOff) {
        recordContext({ shipNeedsSecondCheck: { from: true, to: false } });
      }

      // Saved as the shade that passes the contrast check (ADR-060), so
      // every stored colour is readable; null returns to the default.
      const accentColor =
        input.accentColor === undefined || input.accentColor === null
          ? input.accentColor
          : safeAccent(normalizeHex(input.accentColor) ?? '').accent;

      // A new logo is attached in this transaction and the old released,
      // so one is never left both unused and kept (ADR-059); the square
      // logo too (ADR-060, amended).
      const logoChanges = await this.files.swapFile(
        tx,
        organizationId,
        'logo',
        existing.logoFileId,
        input.logoFileId,
      );
      const squareLogoChanges = await this.files.swapFile(
        tx,
        organizationId,
        'square_logo',
        existing.squareLogoFileId,
        input.squareLogoFileId,
      );

      if (input.defaultSalePriceListId) {
        await this.priceListChecks.assertAssignable(
          tx,
          organizationId,
          input.defaultSalePriceListId,
          'sale',
        );
      }

      const changesBase =
        input.baseCurrency !== undefined &&
        input.baseCurrency !== existing.baseCurrency;

      /**
       * Fixed once used (ADR-048). A value or a rate is denominated in the
       * base, and changing it would silently re-denominate every one. The
       * opening rows are zero and carry no rate, so an organization holding
       * stock can still set its first.
       */
      if (changesBase) {
        const [valued] = await tx
          .select({ id: stockValuations.id })
          .from(stockValuations)
          .where(
            and(
              eq(stockValuations.organizationId, organizationId),
              sql`(${stockValuations.value} <> 0 or ${stockValuations.exchangeRate} is not null)`,
            ),
          )
          .limit(1);

        if (valued) {
          throw new ConflictException(
            t(
              {
                id: 'organizations.baseCurrencyFixed',
                defaultMessage:
                  'Stock is already valued in {baseCurrency}, so the base currency cannot change',
              },
              { baseCurrency: existing.baseCurrency },
            ),
          );
        }
      }

      const changes = {
        // Only when it differs, so a save of the same name records nothing.
        ...(input.name !== undefined && input.name !== existing.name
          ? { name: input.name }
          : {}),
        ...(input.taxRegistrationNumber !== undefined
          ? {
              // Empty clears it: the column refuses a blank, and a cleared
              // field in a form arrives as "".
              taxRegistrationNumber: input.taxRegistrationNumber || null,
            }
          : {}),
        ...(changesWhatWeDo ? { whatWeDo } : {}),
        ...(changesBase ? { baseCurrency: input.baseCurrency } : {}),
        ...(input.defaultSalePriceListId !== undefined
          ? { defaultSalePriceListId: input.defaultSalePriceListId }
          : {}),
        // Never null by here: the DTO refuses it, since every state needs an
        // answer (ADR-050).
        ...(input.licenceNotInForcePolicy !== undefined
          ? { licenceNotInForcePolicy: input.licenceNotInForcePolicy }
          : {}),
        ...(input.licenceExpiredPolicy !== undefined
          ? { licenceExpiredPolicy: input.licenceExpiredPolicy }
          : {}),
        ...(input.licenceRequired !== undefined
          ? { licenceRequired: input.licenceRequired }
          : {}),
        ...(input.shipNeedsPickList !== undefined
          ? { shipNeedsPickList: input.shipNeedsPickList }
          : {}),
        ...(input.shipNeedsSecondCheck !== undefined
          ? { shipNeedsSecondCheck: input.shipNeedsSecondCheck }
          : secondCheckOff
            ? { shipNeedsSecondCheck: false }
            : {}),
        ...(input.shipBackNeedsSupplierReturnNumber !== undefined
          ? {
              shipBackNeedsSupplierReturnNumber:
                input.shipBackNeedsSupplierReturnNumber,
            }
          : {}),
        ...(input.countSheetNeedsSecondPerson !== undefined
          ? { countSheetNeedsSecondPerson: input.countSheetNeedsSecondPerson }
          : {}),
        ...(input.countSheetTolerancePercent !== undefined
          ? { countSheetTolerancePercent: input.countSheetTolerancePercent }
          : {}),
        ...(input.documentLanguage !== undefined
          ? { documentLanguage: input.documentLanguage }
          : {}),
        ...(input.documentSecondLanguage !== undefined
          ? { documentSecondLanguage: input.documentSecondLanguage }
          : {}),
        ...(input.requiredNameLanguages !== undefined
          ? { requiredNameLanguages: input.requiredNameLanguages }
          : {}),
        ...(logoChanges ? { logoFileId: input.logoFileId } : {}),
        ...(squareLogoChanges
          ? { squareLogoFileId: input.squareLogoFileId }
          : {}),
        ...(accentColor !== undefined ? { accentColor } : {}),
        ...(input.rail !== undefined ? { rail: input.rail } : {}),
        ...(input.logoOnDocuments !== undefined
          ? { logoOnDocuments: input.logoOnDocuments }
          : {}),
        ...(input.paperSize !== undefined
          ? { paperSize: input.paperSize }
          : {}),
        ...(input.timeZone !== undefined ? { timeZone: input.timeZone } : {}),
        ...(input.expiryWarningDays !== undefined
          ? { expiryWarningDays: input.expiryWarningDays }
          : {}),
        ...(input.expiryCriticalDays !== undefined
          ? { expiryCriticalDays: input.expiryCriticalDays }
          : {}),
        ...(input.idleSignOutMinutes !== undefined
          ? { idleSignOutMinutes: input.idleSignOutMinutes }
          : {}),
        ...(input.idleSignOutScope !== undefined
          ? { idleSignOutScope: input.idleSignOutScope }
          : {}),
      };

      // Nothing to write, so nothing to record: What we do's words saved
      // again, which the log keeps out by name, or a body with nothing in it.
      if (Object.keys(changes).length === 0) {
        recordUnchanged();
        return;
      }

      await tx
        .update(organizations)
        .set(changes)
        .where(eq(organizations.id, organizationId));

      /**
       * Another time zone moves the organization's today, back as well as
       * on, and with it what of each code has expired (ADR-095, S11a): the
       * fill is set back, so every count works each code out until it is
       * filled again, which starts once this commits (E13). Its start moves
       * too, so a fill already under way, its batches read on the old
       * zone's today, never marks it filled (code-facts-upkeep.ts). Each
       * save's kept facts read today at their own statement.
       */
      if (
        input.timeZone !== undefined &&
        input.timeZone !== existing.timeZone
      ) {
        zoneChanged = organizationId;
        await tx
          .update(codeFactFills)
          .set({ startedAt: sql`now()`, filledAt: null })
          .where(eq(codeFactFills.organizationId, organizationId));
      }
    });
    if (zoneChanged) this.timeZoneChanges.changed(zoneChanged);
  }

  /**
   * Creates the registered address or replaces it — one row, updated in
   * place, so "the address on our invoices" never has two answers. Sent
   * whole: a field left out is cleared, as a PUT says.
   */
  async setAddress(input: OrganizationAddressDto) {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      const fields = {
        line1: input.line1,
        line2: input.line2 ?? null,
        city: input.city ?? null,
        region: input.region ?? null,
        postalCode: input.postalCode ?? null,
        country: input.country,
      };

      const existing = await registeredAddress(tx, organizationId);

      /**
       * The log keeps what the address replaced, as every other setting on
       * the organization does: issued invoices keep their own copy, but only
       * the log can say what the address was before a given day. Null for
       * each line when there was none yet.
       */
      recordPrevious({
        line1: existing?.line1 ?? null,
        line2: existing?.line2 ?? null,
        city: existing?.city ?? null,
        region: existing?.region ?? null,
        postalCode: existing?.postalCode ?? null,
        country: existing?.country ?? null,
      });

      if (existing) {
        await tx
          .update(addresses)
          .set(fields)
          .where(
            and(
              eq(addresses.organizationId, organizationId),
              eq(addresses.id, existing.id),
            ),
          );
        return;
      }

      await tx.insert(addresses).values({
        ...fields,
        organizationId,
        ownerOrganizationId: organizationId,
        isBilling: true,
        isDefault: true,
      });

      this.logger.log(`Registered address set for ${organizationId}`);
    });
  }
}
