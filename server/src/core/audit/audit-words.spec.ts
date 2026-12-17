import { type Locale, SUPPORTED_LOCALES } from '../../common/locales';
import { canonicalTimeZone } from '../../common/today';
import { AUDIT_ACTIONS } from './audit-actions';
import { AUDIT_FIELDS, type FieldSpec } from './audit-fields';
import { REFERENCE_KINDS } from './audit-references';
import {
  actionNameOf,
  type Reading,
  wordEntry,
  zoneLabel,
} from './audit-words';

const ID = '01a1522b-9d85-7367-8cdd-796c3ee07a68';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** A word in the code's own casing: taxCodeId, deliverToId. */
const CAMEL = /\b[a-z]+[A-Z][A-Za-z]*\b/;

const IN_ENGLISH: Reading = { locale: 'en', timeZone: 'UTC', readerId: null };

/** A field as an organization's settings would record it. */
function entry(payload: Record<string, unknown>) {
  return {
    action: AUDIT_ACTIONS.ORGANIZATION_UPDATED,
    resourceType: 'organization',
    payload,
  };
}

/** Each value a reader may be given, as a payload holds it. */
function samplesOf(spec: FieldSpec): unknown[] {
  const { read } = spec;
  if (typeof read === 'object') {
    return 'set' in read ? Object.keys(read.set) : [ID, null];
  }
  switch (read) {
    case 'reference':
      // Named as written (ADR-076), named nothing, and an old row's bare id.
      return [{ id: ID, label: 'SO-000009' }, { id: ID, label: null }, ID];
    case 'day':
      // A day; one stored as UTC midnight before ADR-052; an organization's
      // midnight, as a filter on a list of moments sends it.
      return ['2026-10-18', '2026-10-18T00:00:00.000Z', '2026-09-30T16:00:00Z'];
    case 'dayAfter':
      // A range's end: the organization's midnight after its last day, and
      // UTC midnight.
      return ['2026-10-08T07:00:00.000Z', '2026-10-08T00:00:00.000Z'];
    case 'boolean':
      return [true, false];
    case 'language':
      return ['fr-CA', ['en', 'zh-Hans']];
    case 'country':
      return ['CA'];
    case 'timeZone':
      return ['America/Vancouver'];
    case 'action':
      return [AUDIT_ACTIONS.ORDER_CREATED];
    case 'permission':
      return [['orders.view', 'orders.view_prices']];
    case 'text':
      return ['Spring catalogue', '12.5000', ID];
  }
}

/** The fields that hold a shape rather than a value. */
const SHAPED: Record<string, unknown[]> = {
  lines: [
    [
      {
        lineId: { id: ID, label: 'MAGCAP-60' },
        quantity: '2',
        resolution: 'replace',
      },
    ],
  ],
  filters: [
    { id: ID, actorId: { id: ID, label: null }, partnerId: ID, from: ID },
  ],
};

/**
 * One vocabulary the code cannot skip (ADR-076): every declared field, in
 * each language, as a value and as a change, reads with no UUID, no code
 * name and no stored code.
 */
describe('wordEntry, every declared field', () => {
  const fields = Object.entries(AUDIT_FIELDS) as [string, FieldSpec][];

  it.each(SUPPORTED_LOCALES)('reads in words, in %s', (locale) => {
    const reading: Reading = {
      locale,
      timeZone: 'Asia/Shanghai',
      readerId: null,
    };

    for (const [key, spec] of fields) {
      for (const sample of [...samplesOf(spec), ...(SHAPED[key] ?? [])]) {
        for (const payload of [
          { [key]: sample },
          { [key]: { from: null, to: sample } },
        ]) {
          const { details } = wordEntry(entry(payload), reading);
          for (const detail of details) {
            expect(detail.field, key).not.toBe(key);
            for (const text of [
              detail.field,
              detail.from?.text,
              detail.value?.text,
            ]) {
              if (!text) continue;
              expect(text, `${key}: ${JSON.stringify(sample)}`).not.toMatch(
                UUID,
              );
              expect(text, `${key}: ${JSON.stringify(sample)}`).not.toMatch(
                CAMEL,
              );
            }
          }
        }
      }

      const { read } = spec;
      if (typeof read === 'object' && 'set' in read) {
        for (const code of Object.keys(read.set)) {
          const [detail] = wordEntry(entry({ [key]: code }), reading).details;
          expect(detail.value?.text, `${key}: ${code}`).not.toBe(code);
        }
      }
    }
  });

  it('declares as a reference every key the write side names, and no other', () => {
    const declared = fields
      .filter(([, spec]) => spec.read === 'reference')
      .map(([key]) => key)
      .sort();
    expect(declared).toEqual(Object.keys(REFERENCE_KINDS).sort());
  });

  it.each(SUPPORTED_LOCALES)('names every action, in %s', (locale) => {
    for (const action of Object.values(AUDIT_ACTIONS)) {
      const name = actionNameOf(action, locale);
      expect(name, action).not.toBe(action);
      expect(name, action).not.toMatch(/[a-z][._][a-z]/);
      expect(name, action).not.toMatch(CAMEL);
    }
  });
});

/**
 * A day reads as the day it names (ADR-052, ADR-072): a filter on a list of
 * moments is the organization's midnight, an old day its UTC midnight.
 */
/** An export of Reorder points names its filter in words (ADR-085). */
describe('wordEntry, a filter on Low or Out', () => {
  it('reads Reorder points’ status filter in the reader’s language', () => {
    const filters = (status: string, locale: Locale) =>
      wordEntry(entry({ list: 'reorder_points', filters: { status } }), {
        locale,
        timeZone: 'UTC',
        readerId: null,
      }).details.find((detail) => detail.field !== 'List')?.value?.text;

    expect(filters('low', 'en')).toBe('Status Low');
    expect(filters('out', 'en')).toBe('Status Out');
    expect(filters('low', 'zh-Hans')).not.toMatch(/low/);
  });
});

/**
 * An export of Partners names its filters as the list's pills do, each
 * after Only, and its search as every list's export names one (ADR-026's
 * amendment for #818, S3a).
 */
describe('wordEntry, a filter on Customers, Suppliers or Retired', () => {
  const filters = (kept: Record<string, unknown>, locale: Locale) =>
    wordEntry(entry({ list: 'partners', filters: kept }), {
      locale,
      timeZone: 'UTC',
      readerId: null,
    }).details[1]?.value?.text;

  it('reads each of Partners’ filters after Only, in each language', () => {
    const read = (locale: Locale) =>
      [{ kind: 'customer' }, { kind: 'supplier' }, { retired: 'true' }].map(
        (kept) => filters(kept, locale),
      );

    expect(read('en')).toEqual([
      'Only Customers',
      'Only Suppliers',
      'Only Retired',
    ]);
    expect(read('fr-CA')).toEqual([
      'Seulement Clients',
      'Seulement Fournisseurs',
      'Seulement Retirés',
    ]);
    expect(read('zh-Hans')).toEqual(['仅 客户', '仅 供应商', '仅 已归档']);
  });

  it('reads a search beside Customers, in each language', () => {
    // As jsonb keeps them: their keys by length.
    const searched = { kind: 'customer', search: 'north' };

    expect(filters(searched, 'en')).toBe('Only Customers, Search north');
    expect(filters(searched, 'fr-CA')).toBe(
      'Seulement Clients, Recherche north',
    );
    expect(filters(searched, 'zh-Hans')).toBe('仅 客户, 搜索 north');
  });
});

/**
 * A movement's reason in Movements' own words, as its export names it,
 * each with its capital, never the older Receipt or Shipment (136a).
 */
describe('wordEntry, a movement’s reason', () => {
  it('reads the reason in Movements’ words, in each language', () => {
    const reason = (value: string, locale: Locale) =>
      wordEntry(
        {
          action: AUDIT_ACTIONS.STOCK_MOVEMENT_RECORDED,
          resourceType: 'stock_movement',
          payload: { reason: value },
        },
        { locale, timeZone: 'UTC', readerId: null },
      ).details.map((detail) => [detail.field, detail.value?.text]);

    expect(reason('receipt', 'en')).toEqual([['Reason', 'Received']]);
    expect(reason('shipment', 'en')).toEqual([['Reason', 'Shipped']]);
    expect(reason('adjustment', 'en')).toEqual([['Reason', 'Corrected']]);
    expect(reason('consumption', 'en')).toEqual([['Reason', 'Used in a run']]);
    expect(reason('receipt', 'fr-CA')).toEqual([['Motif', 'Reçu']]);
    expect(reason('sample', 'fr-CA')).toEqual([
      ['Motif', 'Envoyé en échantillon'],
    ]);
    expect(reason('adjustment', 'zh-Hans')).toEqual([['原因', '调整']]);
  });

  // ADR-094, U1: a move between lots names both, the lot it went to
  // after the lot it left, each a link, and its reason as its action,
  // the name its row on Movements reads.
  it('reads a move between lots as Moved to another lot, naming the lot it went to after the lot it left', () => {
    const LOT_B = '01a20b34-085b-7f2e-b451-29688f02b7c3';
    const words = (locale: Locale) =>
      wordEntry(
        {
          action: AUDIT_ACTIONS.STOCK_MOVEMENT_RECORDED,
          resourceType: 'stock_movement',
          // As jsonb keeps it: its keys by length.
          payload: {
            sku: 'K2-60CT',
            lotId: { id: ID, label: 'K2-2609' },
            reason: 'lot_change',
            toLotId: { id: LOT_B, label: 'K2-2609B' },
            lotChange: 'between_lots',
          },
        },
        { locale, timeZone: 'UTC', readerId: null },
      ).details;

    const details = words('en');
    expect(details.map((detail) => [detail.field, detail.value?.text])).toEqual(
      [
        ['Code', 'K2-60CT'],
        ['Lot', 'K2-2609'],
        ['To lot', 'K2-2609B'],
        ['Reason', 'Moved to another lot'],
      ],
    );
    expect(details[1].value?.link).toEqual({ kind: 'lot', id: ID });
    expect(details[2].value?.link).toEqual({ kind: 'lot', id: LOT_B });
    expect(words('fr-CA').at(-1)?.value?.text).toBe(
      'Déplacé vers un autre lot',
    );
    expect(words('zh-Hans').at(-1)?.value?.text).toBe('转入其他批次');
  });

  // The filter's one option for the three kinds of lot change, as an
  // export of Movements records it.
  it('names a filter on lot changes as the filter does, Lot changes', () => {
    const { details } = wordEntry(
      entry({ list: 'movements', filters: { reason: 'lot_change' } }),
      IN_ENGLISH,
    );
    expect(
      details.find((detail) => detail.field === 'Filters')?.value?.text,
    ).toBe('Reason Lot changes');
  });
});

describe('wordEntry, a day', () => {
  it('reads a filter on moments as the organization’s day', () => {
    const { details } = wordEntry(
      entry({ list: 'audit', filters: { from: '2026-09-30T16:00:00.000Z' } }),
      { locale: 'en', timeZone: 'Asia/Shanghai', readerId: null },
    );
    const filters = details.find((detail) => detail.field === 'Filters');
    expect(filters?.value?.text).toBe('From 2026-10-01');
  });

  it('reads a filter’s end, the start of the day after, as the last day', () => {
    const { details } = wordEntry(
      entry({
        list: 'audit',
        filters: {
          from: '2026-09-30T16:00:00.000Z',
          until: '2026-10-07T16:00:00.000Z',
        },
      }),
      { locale: 'en', timeZone: 'Asia/Shanghai', readerId: null },
    );
    const filters = details.find((detail) => detail.field === 'Filters');
    expect(filters?.value?.text).toBe('From 2026-10-01, To 2026-10-07');
  });

  it('reads a day stored as UTC midnight, before ADR-052, as that day', () => {
    const [detail] = wordEntry(entry({ dueDate: '2026-11-18T00:00:00.000Z' }), {
      locale: 'en',
      timeZone: 'America/Vancouver',
      readerId: null,
    }).details;
    expect(detail.value).toEqual({ text: '2026-11-18', day: '2026-11-18' });
  });
});

/** No person is named (ADR-038): one filtered on is "you" to themselves. */
describe('wordEntry, a person', () => {
  const yours = entry({
    list: 'your-activity',
    filters: { actorId: { id: ID, label: null } },
  });

  it('reads a filter on the reader as "you", and on anyone else as one person', () => {
    const mine = wordEntry(yours, { ...IN_ENGLISH, readerId: ID }).details;
    const theirs = wordEntry(yours, IN_ENGLISH).details;

    const filters = (details: typeof mine) =>
      details.find((detail) => detail.field === 'Filters')?.value?.text;
    expect(filters(mine)).toBe('Person you');
    expect(filters(theirs)).toBe('Person one person');
  });
});

/** A list reads as British English writes one, as the copy does. */
describe('wordEntry, a list', () => {
  it('joins three with no comma before the and', () => {
    const [detail] = wordEntry(
      entry({ requiredNameLanguages: ['en', 'fr-CA', 'zh-Hans'] }),
      IN_ENGLISH,
    ).details;

    expect(detail.value?.text).toBe(
      'English, Canadian French and Simplified Chinese',
    );
  });
});

/** A shipment has no page: it links to its order (ADR-076). */
describe('wordEntry, a shipment', () => {
  const ORDER = '01a15178-4bc8-7967-a6f1-d72516cc29ae';

  it('links to its order, by the id stored beside it', () => {
    const [detail] = wordEntry(
      entry({ shipmentId: { id: ID, label: 'SO-000009', orderId: ORDER } }),
      IN_ENGLISH,
    ).details;
    expect(detail.value).toEqual({
      text: 'SO-000009',
      link: { kind: 'order', id: ORDER },
    });
  });

  it('reads as plain text when written before its order was stored', () => {
    const [detail] = wordEntry(
      entry({ shipmentId: { id: ID, label: 'SO-000009' } }),
      IN_ENGLISH,
    ).details;
    expect(detail.value).toEqual({ text: 'SO-000009', link: null });
  });
});

/** A time zone changed on the organization, as its route records it. */
function zoneChange(from: string, to: string) {
  return entry({ timeZone: { from, to } });
}

/** The dash before the city: spaced in English and French, doubled in Chinese. */
const DASH: Record<Locale, string> = {
  en: ' — ',
  'fr-CA': ' — ',
  'zh-Hans': '——',
};

/**
 * A zone reads as the client's picker says it (ADR-072, ADR-076): its name
 * in the reader's language, then its city, never its id. The name is
 * ICU's, and ICU renames zones (#343), so these check the label's shape,
 * never the name's words.
 */
describe('wordEntry, a time zone', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('names the zone, then its city after a dash', () => {
    const [detail] = wordEntry(
      zoneChange('UTC', 'America/Vancouver'),
      IN_ENGLISH,
    ).details;

    expect(detail.field).toBe('Time zone');
    expect(detail.value?.text).toMatch(/^\S.* — Vancouver$/);
  });

  it('reads an older name as the zone is called now', () => {
    const [detail] = wordEntry(
      zoneChange('UTC', 'Asia/Calcutta'),
      IN_ENGLISH,
    ).details;

    expect(detail.value?.text).toMatch(/^\S.* — Kolkata$/);
  });

  // UTC's generic name is an offset, GMT+00:00, which says nothing to a
  // reader, on Home or in an invitation's email (ADR-091's review).
  it('names UTC in words, not as an offset', () => {
    expect(zoneLabel('en', 'UTC')).toBe('Coordinated Universal Time — UTC');
  });

  // On a winter day, when ICU's own names for some zones carry brackets:
  // Vancouver's, "Pacific Time (Canada)", since British Columbia stayed on
  // UTC−7 (#343). A city in brackets after it would double them.
  it('puts every city after the dash, never in brackets, in every zone and language', () => {
    vi.useFakeTimers({
      now: new Date('2026-12-01T20:00:00.000Z'),
      toFake: ['Date'],
    });

    for (const locale of SUPPORTED_LOCALES) {
      for (const zone of Intl.supportedValuesOf('timeZone')) {
        const current = canonicalTimeZone(zone) ?? zone;
        const city = (current.split('/').pop() ?? current).replace(/_/g, ' ');
        const label = zoneLabel(locale, zone);

        expect(label.endsWith(`${DASH[locale]}${city}`), label).toBe(true);
        expect(label.length).toBeGreaterThan(`${DASH[locale]}${city}`.length);
        expect(label).not.toMatch(/[)）]\s*[(（]/);
      }
    }
  });

  it('keeps the id when there is no zone to name', () => {
    const [detail] = wordEntry(
      zoneChange('UTC', 'Mars/Olympus_Mons'),
      IN_ENGLISH,
    ).details;

    expect(detail.value?.text).toBe('Mars/Olympus_Mons');
  });
});

// ADR-099, amended, R11: a consignment record's rows read as its own
// kind, a loan's as before; an action naming no kind reads alike.
describe('wordEntry, a consignment record', () => {
  const row = (action: string, payload: Record<string, unknown> | null) =>
    wordEntry({ action, resourceType: 'lent_record', payload }, IN_ENGLISH);

  it('names a consignment record’s raise, change, cancel, hand-over and day by its kind, a loan’s as Lent record', () => {
    const consignment = { recordKind: 'consignment' };
    expect(
      [
        'lent_record.created',
        'lent_record.updated',
        'lent_record.cancelled',
        'lent_record.handed_over',
        'lent_record.day_moved',
        'lent_record.sold_reported',
      ].map((action) => row(action, consignment).actionName),
    ).toEqual([
      'Consignment record raised',
      'Consignment record changed',
      'Consignment record cancelled',
      'Consignment record handed over',
      'Next report due moved',
      'Reported sold',
    ]);
    expect(row('lent_record.created', consignment).resourceTypeName).toBe(
      'Consignment record',
    );

    const loan = row('lent_record.created', { purpose: 'show' });
    expect([loan.actionName, loan.resourceTypeName]).toEqual([
      'Lent record raised',
      'Lent record',
    ]);
    expect(row('lent_record.created', null).actionName).toBe(
      'Lent record raised',
    );
  });

  it('names the report number Report no., one name for a store’s and a loan holder’s, in each language, as typed (CS37b; second review 2-9)', () => {
    expect(
      SUPPORTED_LOCALES.map((locale: Locale) =>
        wordEntry(
          {
            action: 'lent_record.sold_reported',
            resourceType: 'lent_record',
            payload: { reportNumber: 'KNH-0412' },
          },
          { ...IN_ENGLISH, locale },
        ).details.map((detail) => [detail.field, detail.value?.text]),
      ),
    ).toEqual([
      [['Report no.', 'KNH-0412']],
      [['No de relevé', 'KNH-0412']],
      [['对方销售清单编号', 'KNH-0412']],
    ]);
  });

  it('names it in each language', () => {
    expect(
      SUPPORTED_LOCALES.map(
        (locale: Locale) =>
          wordEntry(
            {
              action: 'lent_record.created',
              resourceType: 'lent_record',
              payload: { recordKind: 'consignment' },
            },
            { ...IN_ENGLISH, locale },
          ).actionName,
      ),
    ).toEqual([
      'Consignment record raised',
      'Bon de consignation établi',
      '寄售单已开',
    ]);
  });
});
