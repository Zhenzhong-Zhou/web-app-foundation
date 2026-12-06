import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import { EXPORT_LIMIT } from '../../common/export';
import { namePinyin, pinyinOf } from '../../common/pinyin';
import { searchTerms } from '../../common/search';
import {
  type FieldValues,
  recordContext,
} from '../../core/audit/audit-context';
import { assertLanguagePair } from '../../core/organizations/document-languages';
import { isUniqueViolation } from '../../database/errors';
import { addresses, contacts, partners } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { assertListAssignable } from '../price-lists/list-price';
import type { CreatePartnerDto } from './dto/create-partner.dto';
import type { ExportPartnersDto } from './dto/export-partners.dto';
import type { Partner, PartnerDetail } from './dto/partner-response.dto';
import type { UpdatePartnerDto } from './dto/update-partner.dto';
import { partnerRank, partnerRecordMatches } from './partner-search';
import { addressOf, contactOf, partnerOf } from './partner-views';

/**
 * Everyone the organization trades with, in one table (ADR-026).
 *
 * No customer or supplier split, and no role filter here either: what a partner
 * is follows from what has been traded with them, which is a join over orders
 * and belongs to the orders module rather than this one.
 */
@Injectable()
export class PartnersService {
  private readonly logger = new Logger(PartnersService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Ordered by name, including retired ones.
   *
   * Retired partners are listed rather than hidden because the screen that
   * reads this is a directory, and a name that vanished is harder to explain
   * than one shown as inactive. The order form filters them out instead —
   * that is where an inactive partner would be a mistake.
   *
   * With a search, only the partners it finds, as the lookup finds them
   * (partner-search), the closest first, then by name.
   */
  async list(search?: string): Promise<Partner[]> {
    const terms = search ? searchTerms(search) : null;
    const rows = await this.tenantDb.select(
      partners,
      terms ? partnerRecordMatches(terms) : undefined,
      {
        orderBy: terms
          ? [partnerRank(terms), asc(partners.name), asc(partners.id)]
          : asc(partners.name),
      },
    );
    return rows.map(partnerOf);
  }

  /**
   * Customers and suppliers as a spreadsheet (ADR-057), each with its
   * billing address on one line: the default one, else the first, of those
   * still in use. The partners its list shows: those its search finds, and
   * only the retired ones when asked. At most EXPORT_LIMIT + 1 rows, for
   * withinLimit to judge.
   */
  exportRows(query: ExportPartnersDto = {}) {
    const terms = query.search ? searchTerms(query.search) : null;

    return this.tenantDb.transaction(async (tx, organizationId) =>
      tx
        .select({
          id: partners.id,
          name: partners.name,
          code: partners.code,
          taxId: partners.taxId,
          documentLanguage: partners.documentLanguage,
          retired: sql<boolean>`not ${partners.isActive}`,
          // The outer partners.id written out in full: with no join, Drizzle
          // writes a column without its table, and a bare "id" inside the
          // subquery would be the address's own.
          billingAddress: sql<string | null>`(
            select concat_ws(', ', ${addresses.line1}, ${addresses.line2},
              ${addresses.city}, ${addresses.region}, ${addresses.postalCode},
              ${addresses.country})
            from ${addresses}
            where ${addresses.partnerId} = ${sql.raw('"partners"."id"')}
              and ${addresses.isBilling} and ${addresses.isActive}
            order by ${addresses.isDefault} desc, ${addresses.id}
            limit 1
          )`,
        })
        .from(partners)
        .where(
          and(
            eq(partners.organizationId, organizationId),
            terms ? partnerRecordMatches(terms) : undefined,
            query.retired === 'true' ? eq(partners.isActive, false) : undefined,
          ),
        )
        .orderBy(asc(partners.name))
        .limit(EXPORT_LIMIT + 1),
    );
  }

  async findById(partnerId: string) {
    const [partner] = await this.tenantDb.select(
      partners,
      eq(partners.id, partnerId),
    );

    if (!partner)
      throw new NotFoundException(
        t({ id: 'partners.suchPartner', defaultMessage: 'No such partner' }),
      );

    return partner;
  }

  async create(input: CreatePartnerDto) {
    assertLanguagePair(
      input.documentLanguage ?? null,
      input.documentSecondLanguage ?? null,
    );

    try {
      const [partner] = await this.tenantDb
        .insert(partners, {
          name: input.name,
          namePinyin: namePinyin(input.name),
          code: input.code,
          taxId: input.taxId,
          notes: input.notes,
          documentLanguage: input.documentLanguage ?? null,
          documentSecondLanguage: input.documentSecondLanguage ?? null,
          minDaysLeft: input.minDaysLeft ?? null,
          isCustomer: input.isCustomer ?? false,
          isSupplier: input.isSupplier ?? false,
        })
        .returning();

      this.logger.log(`Partner ${partner.id} created`);
      return partner;
    } catch (error) {
      if (isUniqueViolation(error)) {
        /**
         * The only unique constraint on the table, and it is on code. Names are
         * deliberately not unique: two branches of one company are two
         * partners, and refusing the second would push someone into inventing
         * "Acme (2)".
         */
        throw new ConflictException(
          t(
            {
              id: 'partners.codeCodeUsedAnother',
              defaultMessage: 'Code {code} is already used by another partner',
            },
            { code: input.code },
          ),
        );
      }
      throw error;
    }
  }

  async update(partnerId: string, input: UpdatePartnerDto) {
    // Scoped, so a partner in another organization is simply not found.
    const [existing] = await this.tenantDb.select(
      partners,
      eq(partners.id, partnerId),
    );

    if (!existing)
      throw new NotFoundException(
        t({ id: 'partners.suchPartner', defaultMessage: 'No such partner' }),
      );

    // The pair as it will stand (ADR-054): a side left out keeps its value.
    assertLanguagePair(
      input.documentLanguage !== undefined
        ? input.documentLanguage
        : existing.documentLanguage,
      input.documentSecondLanguage !== undefined
        ? input.documentSecondLanguage
        : existing.documentSecondLanguage,
    );

    // A named list must be this organization's, price the right side, and
    // still be in use (ADR-049). null clears, and needs no check.
    if (input.salePriceListId || input.purchasePriceListId) {
      await this.tenantDb.transaction(async (tx, organizationId) => {
        if (input.salePriceListId) {
          await assertListAssignable(
            tx,
            organizationId,
            input.salePriceListId,
            'sale',
          );
        }
        if (input.purchasePriceListId) {
          await assertListAssignable(
            tx,
            organizationId,
            input.purchasePriceListId,
            'purchase',
          );
        }
      });
    }

    // A mark set or cleared, from and to, in the partner's History
    // (ADR-026's amendment for #818, R4). Only a mark that moves: a save
    // may send both as they were, which is no change to tell.
    recordContext({
      ...markChange('isCustomer', existing.isCustomer, input.isCustomer),
      ...markChange('isSupplier', existing.isSupplier, input.isSupplier),
    });

    try {
      await this.tenantDb.update(
        partners,
        { ...input, ...pinyinOf(input.name) },
        eq(partners.id, partnerId),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          t(
            {
              id: 'partners.codeCodeUsedAnother',
              defaultMessage: 'Code {code} is already used by another partner',
            },
            { code: input.code },
          ),
        );
      }
      throw error;
    }

    this.logger.log(`Partner ${partnerId} updated`);
  }

  /**
   * A partner with its addresses and contacts, for the detail screen.
   *
   * Separate from findById rather than replacing it, because the two child
   * services call findById to check the partner exists before writing — and if
   * that call also fetched both child collections, every address insert would
   * drag two pointless queries behind it. Worse, PartnersService cannot depend
   * on those services to do the fetching: they already depend on it, and the
   * cycle would only show up as a Nest resolution error at boot.
   *
   * So the aggregate root reads inside its own boundary. Addresses and
   * contacts belong to the partner (ADR-028); a detail view always wants all
   * three, and three round trips for one screen is the wrong shape at any
   * scale.
   *
   * Retired rows are included. The screen shows them greyed rather than
   * hiding them — the order form is where the filter belongs, because that is
   * the one place a retired address would be a mistake.
   */
  async findDetail(partnerId: string): Promise<PartnerDetail> {
    const partner = await this.findById(partnerId);

    // Two queries, not a join: a join across both children multiplies rows
    // (three addresses and four contacts is twelve rows to de-duplicate in
    // JS), and these run concurrently anyway.
    const [partnerAddresses, partnerContacts] = await Promise.all([
      this.tenantDb.select(addresses, eq(addresses.partnerId, partnerId), {
        orderBy: [asc(addresses.label)],
      }),
      this.tenantDb.select(contacts, eq(contacts.partnerId, partnerId), {
        orderBy: [asc(contacts.name)],
      }),
    ]);

    return {
      ...partnerOf(partner),
      addresses: partnerAddresses.map(addressOf),
      contacts: partnerContacts.map(contactOf),
    };
  }
}

/** A mark that moved, `{ from, to }` under its audit key, or nothing. */
function markChange(
  key: 'isCustomer' | 'isSupplier',
  from: boolean,
  to: boolean | undefined,
): FieldValues {
  return to === undefined || to === from ? {} : { [key]: { from, to } };
}
