import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, type SQL, sql } from 'drizzle-orm';

import { EXPORT_LIMIT } from '../../common/export';
import { namePinyin, pinyinOf } from '../../common/pinyin';
import { type SearchTerms, searchTerms } from '../../common/search';
import { fromTo, recordContext } from '../../core/audit/audit-context';
import { assertLanguagePair } from '../../core/organizations/document-languages';
import { isUniqueViolation } from '../../database/errors';
import { addresses, contacts, partners } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import type { PartnerKind } from '../../shared/partner-kinds';
import { ofKind } from '../loans/loans-only';
import { assertListAssignable } from '../price-lists/list-price';
import { nameSortKey } from '../stock/item-name';
import type { CreatePartnerDto } from './dto/create-partner.dto';
import type { ExportPartnersDto } from './dto/export-partners.dto';
import type { ListPartnersDto } from './dto/list-partners.dto';
import type { Partner, PartnerDetail } from './dto/partner-response.dto';
import type { UpdatePartnerDto } from './dto/update-partner.dto';
import { countsAs, countsOf, type PartnerSight } from './partner-kinds';
import { partnerRank, partnerRecordMatches } from './partner-search';
import { addressOf, contactOf, partnerOf } from './partner-views';

/**
 * Everyone the organization trades with, in one table (ADR-026).
 *
 * No customer or supplier split: a partner is marked a customer, a
 * supplier, both or neither, and counts as one by its mark or by what has
 * been traded with it, the rule partner-kinds writes once (ADR-026's
 * amendment for #818). Nothing here hides or refuses anyone for either.
 */
@Injectable()
export class PartnersService {
  private readonly logger = new Logger(PartnersService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Ordered by name, including retired ones: a Chinese name by its pinyin,
   * as Items are (D2a, #307's 34), then by id.
   *
   * Retired partners are listed rather than hidden because the screen that
   * reads this is a directory, and a name that vanished is harder to explain
   * than one shown as inactive. The order form filters them out instead —
   * that is where an inactive partner would be a mistake.
   *
   * With a search, only the partners it finds, as the lookup finds them
   * (partner-search), the closest first, then by name. With a kind, only
   * those who count as one, by what the reader may see. Each is sent with
   * what it counts as, by the same rule.
   */
  async list(query: ListPartnersDto, sight: PartnerSight): Promise<Partner[]> {
    const terms = query.search ? searchTerms(query.search) : null;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      const rows = await tx
        .select(partnerRead(organizationId, sight))
        .from(partners)
        .where(listWhere(organizationId, terms, query.kind, sight))
        .orderBy(...partnerOrder(terms));
      return rows.map(partnerOf);
    });
  }

  /**
   * Customers and suppliers as a spreadsheet (ADR-057), each with its
   * billing address on one line: the default one, else the first, of those
   * still in use, and what it counts as. The partners its list shows, in
   * its order: those its search finds, the customers or the suppliers when
   * asked, and only the retired ones when asked. At most EXPORT_LIMIT + 1
   * rows, for withinLimit to judge.
   */
  exportRows(query: ExportPartnersDto, sight: PartnerSight) {
    const terms = query.search ? searchTerms(query.search) : null;

    return this.tenantDb.transaction(async (tx, organizationId) =>
      tx
        .select({
          id: partners.id,
          name: partners.name,
          code: partners.code,
          taxId: partners.taxId,
          ...countsOf(organizationId, sight),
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
            listWhere(organizationId, terms, query.kind, sight),
            query.retired === 'true' ? eq(partners.isActive, false) : undefined,
          ),
        )
        .orderBy(...partnerOrder(terms))
        .limit(EXPORT_LIMIT + 1),
    );
  }

  async findById(partnerId: string) {
    const [partner] = await this.tenantDb.select(
      partners,
      eq(partners.id, partnerId),
    );

    if (!partner) throw noSuchPartner();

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

      // Both marks as added, in the created entry, so History says what
      // was ticked from the first (review 65).
      recordContext({
        isCustomer: partner.isCustomer,
        isSupplier: partner.isSupplier,
      });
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

    if (!existing) throw noSuchPartner();

    // The pair as it will stand (ADR-054): a side left out keeps its value.
    assertLanguagePair(
      input.documentLanguage !== undefined
        ? input.documentLanguage
        : existing.documentLanguage,
      input.documentSecondLanguage !== undefined
        ? input.documentSecondLanguage
        : existing.documentSecondLanguage,
    );

    // Retiring one that holds goods of ours, or whose goods are here, is
    // refused, naming the records (ADR-099, R10; #307's 21): each is
    // settled on its record first.
    if (input.isActive === false && existing.isActive) {
      await this.tenantDb.transaction((tx, organizationId) =>
        refuseWhileGoodsOut(tx, organizationId, existing),
      );
    }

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
      ...fromTo('isCustomer', existing.isCustomer, input.isCustomer),
      ...fromTo('isSupplier', existing.isSupplier, input.isSupplier),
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
   *
   * The partner is read with what it counts as, by what the reader may see,
   * as the list sends it.
   */
  async findDetail(
    partnerId: string,
    sight: PartnerSight,
  ): Promise<PartnerDetail> {
    const [partner] = await this.tenantDb.transaction((tx, organizationId) =>
      tx
        .select(partnerRead(organizationId, sight))
        .from(partners)
        .where(
          and(
            eq(partners.organizationId, organizationId),
            eq(partners.id, partnerId),
          ),
        ),
    );

    if (!partner) throw noSuchPartner();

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

/**
 * The list's order, and its export's (D2a, #307's 34): by the name's sort
 * key, a Chinese name by its pinyin and any other without its accents, as
 * Items and categories sort, numbers in a name read as numbers; then the
 * id, so two partners of one name keep their places. A search ranks the
 * closest first, and the name orders within a rank.
 */
function partnerOrder(terms: SearchTerms | null): SQL[] {
  const byName = sql`${nameSortKey(sql`${partners.namePinyin}`, sql`${partners.name}`)} collate numeric_order`;
  return terms
    ? [partnerRank(terms), byName, asc(partners.id)]
    : [byName, asc(partners.id)];
}

/**
 * A partner as the API sends it (ADR-068), its declared fields and never
 * the row, with what it counts as by what the reader may see: the list's
 * read and the detail's, one shape.
 */
function partnerRead(organizationId: string, sight: PartnerSight) {
  return {
    id: partners.id,
    name: partners.name,
    code: partners.code,
    taxId: partners.taxId,
    salePriceListId: partners.salePriceListId,
    purchasePriceListId: partners.purchasePriceListId,
    documentLanguage: partners.documentLanguage,
    documentSecondLanguage: partners.documentSecondLanguage,
    minDaysLeft: partners.minDaysLeft,
    notes: partners.notes,
    isActive: partners.isActive,
    isCustomer: partners.isCustomer,
    isSupplier: partners.isSupplier,
    ...countsOf(organizationId, sight),
  };
}

/**
 * The partners the list shows, which its export writes too (ADR-057): the
 * organization's, those its search finds, and with a kind those who count
 * as one, by what the reader may see.
 */
function listWhere(
  organizationId: string,
  terms: SearchTerms | null,
  kind: PartnerKind | undefined,
  sight: PartnerSight,
): SQL | undefined {
  return and(
    eq(partners.organizationId, organizationId),
    terms ? partnerRecordMatches(terms) : undefined,
    kind ? countsAs(kind, organizationId, sight) : undefined,
  );
}

/** Another organization's partner, or none, reads as not found. */
function noSuchPartner(): NotFoundException {
  return new NotFoundException(
    t({ id: 'partners.suchPartner', defaultMessage: 'No such partner' }),
  );
}

/**
 * Refuses to retire a partner that still holds goods lent to it, or on
 * consignment, or whose goods are still here on a borrowed record
 * (ADR-099, R10; #307's 21; amended, R11), naming the records by their
 * kind: each is settled on its own record first, by Take back or Close,
 * Report sold too for goods on consignment, Give back or Lost or damaged
 * here. A record to hand over holds nothing yet and stops nothing.
 */
async function refuseWhileGoodsOut(
  tx: Parameters<Parameters<TenantDb['transaction']>[0]>[0],
  organizationId: string,
  partner: { id: string; name: string },
): Promise<void> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    kind: 'lent' | 'consigned' | 'borrowed';
    number: string;
  }>(sql`
    select
      case when ${ofKind('consignment')} then 'consigned' else 'lent' end
        as kind,
      r.number
    from lent_records r
    where r.organization_id = ${org}
      and r.partner_id = ${partner.id}::uuid
      and r.status = 'lent'
    union all
    select 'borrowed' as kind, b.number
    from borrowed_records b
    where b.organization_id = ${org}
      and b.partner_id = ${partner.id}::uuid
      and b.status = 'borrowed'
    order by kind desc, number
  `);
  if (rows.length === 0) return;
  const numbersOf = (kind: (typeof rows)[number]['kind']) =>
    rows.filter((row) => row.kind === kind).map((row) => row.number);
  const lent = numbersOf('lent');
  const consigned = numbersOf('consigned');
  const borrowed = numbersOf('borrowed');
  throw new ConflictException(
    t(
      {
        id: 'partners.retireGoodsOut',
        defaultMessage:
          '{lent, select, none {} other {{name} still holds goods lent on {lentRecords}: take them back, or close what will not come back, on each record. }}{consigned, select, none {} other {{name} still holds goods on consignment on {consignmentRecords}: report them sold, take them back, or close what will not come back, on each record. }}{borrowed, select, none {} other {{name}’s goods are still here on {borrowedRecords}: give them back, or record them lost or damaged here. }}Then retire {name}.',
      },
      {
        name: partner.name,
        lent: lent.length ? 'some' : 'none',
        lentRecords: lent,
        consigned: consigned.length ? 'some' : 'none',
        consignmentRecords: consigned,
        borrowed: borrowed.length ? 'some' : 'none',
        borrowedRecords: borrowed,
      },
    ),
  );
}
