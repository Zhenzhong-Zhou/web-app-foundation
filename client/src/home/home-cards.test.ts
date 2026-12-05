import { createIntl } from 'react-intl';
import { describe, expect, it } from 'vitest';

import en from '../locales/en.json';
import fr from '../locales/fr-CA.json';
import zh from '../locales/zh-Hans.json';
import { homeCard } from '../test/factories';
import { CARDS, tileWords } from './home-cards';

const intlFor = (locale: string, messages: Record<string, string>) =>
  createIntl({ locale, messages, defaultLocale: 'en' });
const intl = intlFor('en', en);

// Home's tile and Customise Home's card draw their badge and line from
// these, so a quiet tile is grey in both.
describe("a tile's words", () => {
  it('gives the badge its tone and the card its line, late, busy and quiet', () => {
    expect(tileWords(intl, homeCard({ count: 4, late: 1 }), 30)).toMatchObject({
      tone: 'late',
      summary: '4 · 1 late',
    });
    expect(tileWords(intl, homeCard({ count: 4 }), 30)).toMatchObject({
      tone: 'busy',
      summary: '4',
    });
    expect(
      tileWords(intl, homeCard({ kind: 'returnsOpen' }), 30),
    ).toMatchObject({
      tone: 'quiet',
      summary: 'No open returns from customers',
    });
  });

  // ADR-098, S11a and S13a: each returns tile names its list first, so it
  // says whose returns they are and which way the goods go, the filter's
  // own word after it; and its quiet words, in each language.
  it('names each returns tile by its list and its filter, and says when it is quiet, in each language', () => {
    const words = (
      locale: string,
      messages: Record<string, string>,
      kind: 'returnsOpen' | 'toShipBack' | 'waitingForSupplier',
    ) => {
      const { title, summary } = tileWords(
        intlFor(locale, messages),
        homeCard({ kind }),
        30,
      );
      return [title, summary];
    };

    expect(words('en', en, 'returnsOpen')).toEqual([
      'Returns from customers · Open',
      'No open returns from customers',
    ]);
    expect(words('en', en, 'toShipBack')).toEqual([
      'Returns to suppliers · To ship back',
      'No returns to ship back',
    ]);
    expect(words('en', en, 'waitingForSupplier')).toEqual([
      'Returns to suppliers · Waiting for the supplier',
      'No returns waiting for a supplier',
    ]);
    expect(words('fr-CA', fr, 'returnsOpen')).toEqual([
      'Retours des clients · En cours',
      'Aucun retour de client en cours',
    ]);
    expect(words('fr-CA', fr, 'toShipBack')).toEqual([
      'Retours aux fournisseurs · À renvoyer',
      'Aucun retour à renvoyer',
    ]);
    expect(words('fr-CA', fr, 'waitingForSupplier')).toEqual([
      'Retours aux fournisseurs · En attente du fournisseur',
      'Aucun retour en attente d’un fournisseur',
    ]);
    expect(words('zh-Hans', zh, 'returnsOpen')).toEqual([
      '客户退回 · 未结',
      '没有未结的客户退回',
    ]);
    expect(words('zh-Hans', zh, 'toShipBack')).toEqual([
      '退给供应商 · 待发回',
      '没有待发回的退货',
    ]);
    expect(words('zh-Hans', zh, 'waitingForSupplier')).toEqual([
      '退给供应商 · 等供应商答复',
      '没有等供应商答复的退货',
    ]);
  });

  // 108a: Low stock counts codes and Expiring soon lots at each place,
  // as their filters say, in each language, by the plural.
  it('says what Low stock and Expiring soon count, in each language', () => {
    const summary = (
      locale: string,
      messages: Record<string, string>,
      kind: 'lowStock' | 'expiring',
      count: number,
      late: number,
    ) =>
      tileWords(intlFor(locale, messages), homeCard({ kind, count, late }), 30)
        .summary;

    expect(summary('en', en, 'lowStock', 8, 2)).toBe('8 codes · 2 out');
    expect(summary('en', en, 'lowStock', 1, 0)).toBe('1 code');
    expect(summary('en', en, 'expiring', 4, 1)).toBe('4 lots · 1 expired');
    expect(summary('en', en, 'expiring', 1, 0)).toBe('1 lot');
    expect(summary('fr-CA', fr, 'lowStock', 8, 2)).toBe('8 codes · 2 épuisés');
    expect(summary('fr-CA', fr, 'expiring', 1, 0)).toBe('1 lot');
    expect(summary('zh-Hans', zh, 'lowStock', 8, 2)).toBe(
      '8 个编码 · 2 项缺货',
    );
    expect(summary('zh-Hans', zh, 'expiring', 4, 0)).toBe('4 个批次');
  });

  it('is not late for a kind that is never late', () => {
    expect(
      tileWords(intl, homeCard({ kind: 'drafts', count: 2, late: 2 }), 30),
    ).toMatchObject({ tone: 'busy', summary: '2' });
  });
});

// Under the red panel while Home is customised: a hidden tile's late items,
// by number, one in the singular, in each language.
describe("a hidden tile's late line", () => {
  const said = (
    locale: string,
    messages: Record<string, string>,
    kind: 'toShip' | 'lowStock',
    count: number,
  ) => {
    const words = intlFor(locale, messages);
    return words.formatMessage(CARDS[kind].late!.hidden, {
      name: tileWords(words, homeCard({ kind, count, late: count }), 30).title,
      count,
    });
  };

  it('says one late item in the singular, with its number', () => {
    expect(said('en', en, 'toShip', 1)).toBe(
      'To ship is hidden; its 1 late order still shows here',
    );
    expect(said('en', en, 'lowStock', 1)).toBe(
      'Low stock is hidden; its 1 item out of stock still shows here',
    );
    expect(said('fr-CA', fr, 'toShip', 1)).toBe(
      'La tuile À expédier est masquée; 1 commande en retard reste ici',
    );
    expect(said('zh-Hans', zh, 'toShip', 1)).toBe(
      '“待发货”已隐藏，但其 1 个逾期订单仍会显示在这里',
    );
  });

  it('says more than one in the plural', () => {
    expect(said('en', en, 'toShip', 2)).toBe(
      'To ship is hidden; its 2 late orders still show here',
    );
    expect(said('fr-CA', fr, 'toShip', 2)).toBe(
      'La tuile À expédier est masquée; ses 2 commandes en retard restent ici',
    );
    expect(said('zh-Hans', zh, 'toShip', 2)).toBe(
      '“待发货”已隐藏，但其 2 个逾期订单仍会显示在这里',
    );
  });
});
