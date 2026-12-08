import { createIntl } from 'react-intl';
import { describe, expect, it } from 'vitest';

import { Permission } from '../api/types.gen';
import en from '../locales/en.json';
import zh from '../locales/zh-Hans.json';
import { accessAreas } from './access-phrases';

// Canadian English, whose lists have no comma before "and".
const intl = createIntl({ locale: 'en-CA', messages: en, defaultLocale: 'en' });

/** The server's Viewer and Admin (permissions.ts), as the session holds them. */
const VIEWER: Permission[] = [
  'users.view',
  'roles.view',
  'organizations.view',
  'products.view',
  'product_licences.view',
  'tax_codes.view',
  'invoices.view',
  'return_authorizations.view',
  'boms.view',
  'locations.view',
  'stock.view',
  'production.view',
  'partners.view',
  'orders.view',
  'orders.view_prices',
];

const ADMIN: Permission[] = [
  ...VIEWER,
  'users.create',
  'users.delete',
  'roles.assign',
  'audit.view',
  'products.create',
  'products.update',
  'product_licences.create',
  'product_licences.update',
  'invoices.create',
  'invoices.update',
  'invoices.delete',
  'return_authorizations.create',
  'return_authorizations.update',
  'boms.create',
  'boms.update',
  'locations.create',
  'locations.update',
  'stock.move',
  'stock.adjust',
  'partners.create',
  'partners.update',
  'orders.create',
  'orders.update',
  'orders.receive',
  'orders.ship',
  'production.create',
  'production.release',
  'production.complete',
];

const sentences = (permissions: Permission[], on = intl) =>
  accessAreas(on, permissions).map(({ label, sentence }) => [label, sentence]);

/**
 * What you can do here (ADR-079), put together from the permissions held,
 * never from the role's name: a sentence per area touched, in the ADR's
 * order, and nothing for an area out of reach.
 */
describe('what you can do here', () => {
  it('says what a Viewer may see, area by area', () => {
    expect(sentences(VIEWER)).toEqual([
      [
        'Stock and locations',
        'See what is on hand, where stock is kept and the history of each lot (one batch of an item, with its own code).',
      ],
      [
        'Items and licences',
        'See the catalogue, recipes (what goes into each item made here) and product licences.',
      ],
      [
        'Orders',
        'See purchase and sales orders, returns to suppliers and their prices.',
      ],
      [
        'Production',
        'See production runs (each makes one batch from a recipe) and what they used.',
      ],
      [
        'Invoices and returns',
        'See invoices, credit notes (each gives back part or all of an invoice) and return authorizations (agreeing what a customer may send back).',
      ],
      ['Costs, prices and tax', 'See tax codes and their rates.'],
      ['Partners', 'See customers and suppliers.'],
      [
        'People and the organization',
        'See who works here and the organization’s settings.',
      ],
    ]);
  });

  it('says what an Admin may do, and not also as seen what they may change', () => {
    expect(sentences(ADMIN)).toEqual([
      [
        'Stock and locations',
        'See what is on hand and the history of each lot (one batch of an item, with its own code); receive, ship and move stock; correct a count; add and change locations.',
      ],
      [
        'Items and licences',
        'Add and change items, recipes (what goes into each item made here) and product licences.',
      ],
      [
        'Orders',
        'See purchase and sales orders, returns to suppliers and their prices; raise, change, confirm and cancel orders; manage returns to suppliers; receive what was ordered; ship what was sold; ship goods back to a supplier.',
      ],
      [
        'Production',
        'See production runs (each makes one batch from a recipe) and what they used; plan and release runs; record what runs make.',
      ],
      [
        'Invoices and returns',
        'See invoices, credit notes (each gives back part or all of an invoice) and return authorizations (agreeing what a customer may send back); draft invoices; change and delete drafts; authorize, cancel and close returns.',
      ],
      ['Costs, prices and tax', 'See tax codes and their rates.'],
      ['Partners', 'Add and change customers and suppliers.'],
      [
        'People and the organization',
        'See who works here, the organization’s settings and the audit log; invite and remove members; change members’ roles.',
      ],
    ]);
  });

  it('says the verbs done to one thing once, and only those held, each phrase apart', () => {
    expect(sentences(['orders.view', 'orders.create', 'orders.ship'])).toEqual([
      [
        'Orders',
        'See purchase and sales orders and returns to suppliers; raise orders; ship what was sold; ship goods back to a supplier.',
      ],
    ]);
    expect(sentences(['orders.update'])).toEqual([
      [
        'Orders',
        'Change, confirm and cancel orders; manage returns to suppliers.',
      ],
    ]);
    expect(
      sentences(['invoices.view', 'invoices.create', 'invoices.issue']),
    ).toEqual([
      [
        'Invoices and returns',
        'See invoices and credit notes (each gives back part or all of an invoice); draft, issue and void invoices.',
      ],
    ]);
    expect(
      sentences(['roles.view', 'roles.create', 'roles.update', 'roles.delete']),
    ).toEqual([
      [
        'People and the organization',
        'See who works here; make, change and delete roles.',
      ],
    ]);
  });

  it('adds without changing, or changes without adding, as held', () => {
    expect(sentences(['products.view', 'products.create'])).toEqual([
      ['Items and licences', 'Add items.'],
    ]);
    expect(sentences(['price_lists.view', 'price_lists.update'])).toEqual([
      ['Costs, prices and tax', 'Change price lists.'],
    ]);
    // Changing costs sets exchange rates too, so both are said as changed.
    expect(sentences(['costs.view', 'costs.update'])).toEqual([
      ['Costs, prices and tax', 'Change costs and exchange rates.'],
    ]);
  });

  it('says setting reorder points as an act of its own (ADR-085)', () => {
    expect(sentences(['stock.view', 'stock.reorder'])).toEqual([
      [
        'Stock and locations',
        'See what is on hand and the history of each lot (one batch of an item, with its own code); set reorder points.',
      ],
    ]);
  });

  // ADR-094, R7: the Owner's alone at first, given in the role editor,
  // said on Your access as what it lets someone do.
  it('says marking a lot’s code as made up here as an act of its own (ADR-094)', () => {
    expect(
      sentences(['stock.view', 'stock.move', 'stock.lot_made_here']),
    ).toEqual([
      [
        'Stock and locations',
        expect.stringMatching(/; mark a lot’s code as made up here\.$/),
      ],
    ]);
  });

  it('leaves out every area out of reach', () => {
    expect(sentences(['stock.view'])).toEqual([
      [
        'Stock and locations',
        'See what is on hand and the history of each lot (one batch of an item, with its own code).',
      ],
    ]);
    expect(sentences([])).toEqual([]);
  });

  it('has words for every permission there is, each alone', () => {
    for (const permission of Object.values(Permission)) {
      const areas = accessAreas(intl, [permission]);
      expect(areas, permission).toHaveLength(1);
      expect(areas[0].sentence, permission).toMatch(/^\p{Lu}.+\.$/u);
    }
  });

  it('joins as Chinese joins a list, with its own full stop', () => {
    const chinese = createIntl({
      locale: 'zh-Hans',
      messages: zh,
      defaultLocale: 'en',
    });
    expect(sentences(VIEWER, chinese)[0]).toEqual([
      '库存和存放地点',
      '查看现有库存、库存存放的位置和每个批次（一个物品的一批货，有自己的编码）的历史记录。',
    ]);
  });
});
