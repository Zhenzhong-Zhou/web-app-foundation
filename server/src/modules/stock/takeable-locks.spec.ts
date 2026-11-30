import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Every module that calls assertTakeable takes lockCodes first (ADR-095,
 * review 14). assertTakeable takes ADR-045's lock on its code; a save that
 * took it before lockCodes would hold a code while it waits for the
 * organization lock behind a wide write, which waits for a save that
 * waits for that code: each waiting for the other until Postgres stops
 * one. code-facts.ts says so ("never lockCodes after assertTakeable"), and
 * this list holds it: each module that calls assertTakeable, with the lock
 * it takes first, lockCodes or a function that takes it, so a new caller
 * is a decision written down.
 */
const SRC = join(__dirname, '..', '..');

/** Each module that calls assertTakeable, and the lock it calls before. */
const TAKERS = new Map<string, string>([
  ['modules/orders/shipping.service.ts', 'lockCodes'],
  ['modules/production-orders/production-close.service.ts', 'lockRunCodes'],
  ['modules/production-orders/production-execution.service.ts', 'lockRunCodes'],
  ['modules/stock/stock.service.ts', 'lockCodes'],
]);

/** The functions that take lockCodes, each with the module defining it. */
const LOCKS = new Map<string, string>([
  ['lockCodes', 'modules/stock/code-facts.ts'],
  ['lockLotCode', 'modules/stock/code-facts.ts'],
  ['lockRunCodes', 'modules/production-orders/run-guards.ts'],
]);

const TAKES = 'assertTakeable(';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'migrations' ? [] : sources(path);
    }
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')
      ? [path]
      : [];
  });
}

/** A module's code, its comments left out. */
const codeOf = (module: string) =>
  readFileSync(join(SRC, module), 'utf8').replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    '',
  );

describe('the codes locked before assertTakeable (ADR-095, review 14)', () => {
  const takers = sources(SRC)
    .map((path) => relative(SRC, path))
    .filter(
      (module) =>
        module !== 'modules/stock/availability.ts' &&
        codeOf(module).includes(TAKES),
    );

  it('names every module that calls assertTakeable, with its lock', () => {
    // Named rather than counted: a failure says which module to decide.
    expect(takers.filter((module) => !TAKERS.has(module)).sort()).toEqual([]);
  });

  it('calls each module’s lock before its first assertTakeable', () => {
    const late = [...TAKERS].filter(([module, lock]) => {
      const code = codeOf(module);
      const locked = code.indexOf(`${lock}(`);
      return locked === -1 || locked > code.indexOf(TAKES);
    });

    expect(late).toEqual([]);
  });

  it('names as a lock only a function that takes lockCodes', () => {
    const named = [...TAKERS.values()].filter((lock) => !LOCKS.has(lock));
    const lockless = [...LOCKS]
      .filter(([lock]) => lock !== 'lockCodes')
      .filter(([lock, module]) => {
        const code = codeOf(module);
        const start = code.indexOf(`function ${lock}(`);
        const body = code.slice(start, code.indexOf('\n}\n', start));
        return start === -1 || !body.includes('lockCodes(');
      });

    expect({ named, lockless }).toEqual({ named: [], lockless: [] });
  });

  /** An entry left after its module stopped calling is a decision nobody re-reads. */
  it('has no stale entries', () => {
    const calling = new Set(takers);
    expect([...TAKERS.keys()].filter((module) => !calling.has(module))).toEqual(
      [],
    );
  });
});
