import {
  type ConcurrencyResult,
  failsItsRun,
  type KnownMiss,
  type Result,
  verdictLabel,
  verdictOf,
} from './report';
import { readScenarios } from './scenarios';

// The typo lookup's (ADR-082).
const typoMiss: KnownMiss = {
  issue: '#225',
  until: '2026-11-30',
  ceilingMs: 450,
};

describe('verdictOf', () => {
  const day = '2026-10-26';

  const typo = (p95: number, on = day, errors = 0) =>
    verdictOf({ p95, errors }, 300, typoMiss, on);

  it('passes within the budget', () => {
    expect(typo(300)).toBe('pass');
  });

  it('reads a miss under the ceiling as known', () => {
    expect(typo(353)).toBe('known');
  });

  it('reads a miss at the ceiling as known', () => {
    expect(typo(450)).toBe('known');
  });

  it('fails a miss over the ceiling', () => {
    expect(typo(451)).toBe('fail');
  });

  it('holds through its end date and fails the day after', () => {
    expect(typo(353, '2026-11-30')).toBe('known');
    expect(typo(353, '2026-12-01')).toBe('fail');
  });

  it('fails with errors, within the budget or the ceiling', () => {
    expect(typo(200, day, 1)).toBe('fail');
    expect(typo(353, day, 1)).toBe('fail');
  });

  it('fails a miss without a known miss, as before', () => {
    expect(verdictOf({ p95: 301, errors: 0 }, 300, null, day)).toBe('fail');
  });
});

describe('known misses', () => {
  // The scenarios with nobody to send to: only what each one carries.
  const scenarios = readScenarios([]);

  it('each name an issue and an end date', () => {
    for (const { knownMiss } of scenarios) {
      if (!knownMiss) continue;
      expect(knownMiss.issue).toMatch(/^#\d+$/);
      expect(knownMiss.until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('holds Take from’s places read as known, #882, through 12 December at up to 600 ms, then fails it (S59a)', () => {
    const places = scenarios.find(
      (scenario) => scenario.name === 'GET /lent-records/:id/hand-over/places',
    );
    expect(places?.knownMiss).toEqual({
      issue: '#882',
      until: '2026-12-12',
      ceilingMs: 600,
    });
    const miss = places!.knownMiss!;
    // 11 December's p95 at large, then the day after the end date, and
    // past the ceiling.
    expect(verdictOf({ p95: 508, errors: 0 }, 300, miss, '2026-12-11')).toBe(
      'known',
    );
    expect(verdictOf({ p95: 508, errors: 0 }, 300, miss, '2026-12-13')).toBe(
      'fail',
    );
    expect(verdictOf({ p95: 601, errors: 0 }, 300, miss, '2026-12-11')).toBe(
      'fail',
    );
  });
});

describe('verdictLabel', () => {
  it('names a known miss by its issue, and says a miss is over budget', () => {
    expect(verdictLabel('pass', null)).toBe('pass');
    expect(verdictLabel('known', typoMiss)).toBe('over budget, known: #225');
    expect(verdictLabel('fail', typoMiss)).toBe('over budget');
  });
});

describe('failsItsRun', () => {
  // Only what it reads: a budget missed, and the concurrency check.
  const missed = [{ verdict: 'fail' }] as Result[];
  const concurrency = (passed: boolean) => ({ passed }) as ConcurrencyResult;

  const run = (round: number | null, passed = true, budgetsEnforced = true) =>
    failsItsRun({
      budgetsEnforced,
      round,
      results: missed,
      concurrency: concurrency(passed),
    });

  it('fails a run judged on its own on a missed budget, as before', () => {
    expect(run(null)).toBe(true);
  });

  it('fails a round only on its concurrency check: the median judges its budgets', () => {
    expect(run(2)).toBe(false);
    expect(run(2, false)).toBe(true);
  });

  it('fails nothing on a budget at large scale, as before', () => {
    expect(run(null, true, false)).toBe(false);
  });
});
