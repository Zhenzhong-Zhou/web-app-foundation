import {
  centsOf,
  fateOf,
  hasReturn,
  moneyOf,
  shortCredit,
} from './write-supplier-returns';

describe('fateOf', () => {
  it('leaves one return in ten open, sends two, answers six and cancels one, by position', () => {
    const fates = Array.from({ length: 20 }, (_, position) => fateOf(position));

    expect(fates).toEqual([
      'open',
      'sent',
      'sent',
      'answered',
      'answered',
      'nothing',
      'answered',
      'answered',
      'answered',
      'cancelled',
      'open',
      'sent',
      'sent',
      'answered',
      'answered',
      'answered',
      'answered',
      'answered',
      'answered',
      'cancelled',
    ]);
  });

  it('answers 60 in every 100, one in twenty of them with Nothing on every line', () => {
    const fates = Array.from({ length: 100 }, (_, position) =>
      fateOf(position),
    );

    expect(fates.filter((fate) => fate === 'open')).toHaveLength(10);
    expect(fates.filter((fate) => fate === 'sent')).toHaveLength(20);
    expect(fates.filter((fate) => fate === 'cancelled')).toHaveLength(10);
    expect(
      fates.filter((fate) => fate === 'answered' || fate === 'nothing'),
    ).toHaveLength(60);
    expect(fates.filter((fate) => fate === 'nothing')).toHaveLength(5);
  });
});

describe('hasReturn', () => {
  it('takes the last purchase of each run of 25, so a short year has none', () => {
    const chosen = Array.from({ length: 60 }, (_, index) => index).filter(
      (index) => hasReturn(index, 25),
    );

    expect(chosen).toEqual([24, 49]);
    expect(
      Array.from({ length: 24 }, (_, index) => index).filter((index) =>
        hasReturn(index, 25),
      ),
    ).toEqual([]);
  });
});

describe('the credit, in whole cents', () => {
  it('reads a decimal string to the cent without a float', () => {
    expect(centsOf('72.000000')).toBe(7200n);
    expect(centsOf('0.5')).toBe(50n);
    expect(centsOf('1234')).toBe(123400n);
    expect(centsOf('19.999')).toBe(1999n);
  });

  it('writes whole cents back as a decimal string', () => {
    expect(moneyOf(7200n)).toBe('72.00');
    expect(moneyOf(5n)).toBe('0.05');
    expect(moneyOf(123456n)).toBe('1234.56');
  });

  it('credits nine tenths of what was expected, rounded down', () => {
    expect(moneyOf(shortCredit(centsOf('72.00')))).toBe('64.80');
    expect(moneyOf(shortCredit(centsOf('0.99')))).toBe('0.89');
  });
});
