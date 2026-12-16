import { createIntl } from 'react-intl';
import { describe, expect, it } from 'vitest';

import type { PileLentOn } from '../api/types.gen';
import en from '../locales/en.json';
import fr from '../locales/fr-CA.json';
import zh from '../locales/zh-Hans.json';
import { holderPlaceName } from '../locations/holders';
import { recordsOf, withHolderOn } from './lent-on';
import { recordStatusWord } from './words';

const on = (
  number: string,
  partnerId: string | null,
  holderName: string,
): PileLentOn => ({
  lentRecordId: `record-${number}`,
  number,
  kind: number.startsWith('CSG-') ? 'consignment' : 'loan',
  partnerId,
  holderName,
  expectedBack: '2026-12-14',
  quantity: '4.0000',
});

const intlFor = (locale: string, messages: Record<string, string>) =>
  createIntl({ locale, messages, defaultLocale: 'en' });

const ACME = [on('LN-000012', 'partner-acme', 'Acme Retail')];
const OWN = [on('LN-000014', null, 'Maria, sales car')];

/**
 * A holder's place as stock reads it (ADR-099, R10; F61): never "at With
 * Acme Retail", in each of the three languages, with words-v3's Chinese.
 */
describe('lent on', () => {
  it('names a holder’s place, and what is there on its records, in each language', () => {
    const english = intlFor('en', en);
    expect(holderPlaceName(ACME, english)).toBe('With Acme Retail');
    expect(holderPlaceName(OWN, english)).toBe('With our own people');
    expect(withHolderOn('4 each', ACME, english)).toBe(
      '4 each with Acme Retail, lent on LN-000012',
    );
    expect(withHolderOn('8 each', OWN, english)).toBe(
      '8 each with our own people, lent on LN-000014',
    );

    expect(withHolderOn('4 个', ACME, intlFor('zh-Hans', zh))).toBe(
      '4 个 在 Acme Retail 处，借出单 LN-000012',
    );
    expect(withHolderOn('4', ACME, intlFor('fr-CA', fr))).toBe(
      '4 chez Acme Retail, prêtés sur LN-000012',
    );
  });

  // ADR-099, amended, words ①: a consignment record's goods are on
  // consignment, and a store holding both kinds says both.
  it('names a store’s goods on consignment on their record, beside a loan’s, in each language', () => {
    const consigned = on('CSG-000003', 'partner-acme', 'Acme Retail');
    const english = intlFor('en', en);
    expect(withHolderOn('4 each', [consigned], english)).toBe(
      '4 each with Acme Retail, on consignment on CSG-000003',
    );
    expect(withHolderOn('6 each', [...ACME, consigned], english)).toBe(
      '6 each with Acme Retail, lent on LN-000012 and on consignment on CSG-000003',
    );
    expect(withHolderOn('4 个', [consigned], intlFor('zh-Hans', zh))).toBe(
      '4 个 在 Acme Retail 处，寄售单 CSG-000003',
    );
    expect(withHolderOn('4', [consigned], intlFor('fr-CA', fr))).toBe(
      '4 chez Acme Retail, en consignation sur CSG-000003',
    );
  });

  it('lists each record once, as the server orders them', () => {
    const second = on('LN-000015', 'partner-acme', 'Acme Retail');
    expect(
      recordsOf([
        { lentOn: ACME },
        { lentOn: [...ACME, second] },
        { lentOn: [] },
      ]).map((record) => record.number),
    ).toEqual(['LN-000012', 'LN-000015']);
  });

  // S14a: a status a later server adds says nothing, never a raw key.
  it('says a record’s status in the top bar’s words, nothing for one this build does not know', () => {
    expect(recordStatusWord('lentRecord', 'lent')).toBe('Lent');
    expect(recordStatusWord('borrowedRecord', 'borrowed')).toBe('Borrowed');
    expect(recordStatusWord('lentRecord', 'on_loan_abroad')).toBeNull();
    expect(recordStatusWord('borrowedRecord', 'lent')).toBeNull();
    expect(recordStatusWord('lentRecord', null)).toBeNull();
  });
});
