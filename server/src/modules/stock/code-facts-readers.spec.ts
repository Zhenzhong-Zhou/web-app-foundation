import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Every module that reads the kept facts reads them through the switch
 * (ADR-095, S16a, E17), or says why it is not a count.
 *
 * An organization not filled, filled under an older version, or with too
 * many rows past their day (factsRead) must be read by the statement each
 * count ran before ADR-095: through the reader with every code worked out,
 * Stock's counts took 2.4 s at the large volume against 0.2 s, and Items'
 * Low set and the bell twice their time, missed because nothing listed
 * them. As code-facts-routes does for the write routes, this names every
 * module of src/ that reads code_facts or waiting_pools, by the tables'
 * names or the readers codeFactsOf and waitingPoolsOf, on one list or the
 * other, so a new reader is a decision written down. A count's module
 * names where its switch is decided, which must call factsRead or
 * factsReadOf, and how many reads it holds, each behind that switch, so
 * a second reader added to a listed module is a decision too (review 1);
 * what each count reads in either case is for the counts' e2e test, which
 * plants wrong facts and finds them unread.
 */
const SRC = join(__dirname, '..', '..');

const text = (module: string) => readFileSync(join(SRC, module), 'utf8');

/**
 * A count's module: the module that decides its switch, and the reads it
 * holds, each a call of codeFactsOf or waitingPoolsOf or a table named in
 * its code, every one behind that switch.
 */
const COUNTS = new Map<string, { decides: string; reads: number }>([
  // Home's Waiting for a cost, the pools' sum (S3a).
  [
    'modules/home/home.service.ts',
    { decides: 'modules/home/home.service.ts', reads: 1 },
  ],
  [
    'modules/stock/low-stock-notices.service.ts',
    { decides: 'modules/stock/low-stock-notices.service.ts', reads: 1 },
  ],
  // Items' Low set (lowItemsOf), its `kept` from Items' list and export.
  [
    'modules/stock/item-stock.ts',
    { decides: 'modules/products/products.service.ts', reads: 1 },
  ],
  [
    'modules/stock/reorder-points-reads.service.ts',
    { decides: 'modules/stock/reorder-points-reads.service.ts', reads: 1 },
  ],
  // The quick filters by item (rowFilters), and by lot with its pools
  // (lotFilters).
  [
    'modules/stock/stock-grouped.service.ts',
    { decides: 'modules/stock/stock-grouped.service.ts', reads: 3 },
  ],
]);

/** The modules that read the tables for no count, each with its reason. */
const NOT_A_COUNT = new Map<string, string>([
  [
    'modules/stock/code-facts.ts',
    'The tables’ own functions: the one rule, the reader and the switch',
  ],
  [
    'modules/stock/code-facts-upkeep.ts',
    'The fill, the renewal and the comparison read the kept rows to write or compare them',
  ],
  ['database/schema/code-facts.ts', 'The tables’ definition'],
  [
    'core/organizations/organization-tables.ts',
    'Names the tables for an organization’s deletion and its export',
  ],
  ['cli/table-diagrams.ts', 'Draws the tables'],
  ['database/seed-volume.ts', 'Counts the rows the volume seed filled'],
]);

const READS = /\b(code_facts|waiting_pools|codeFactsOf|waitingPoolsOf)\b/;
const SWITCH = /\bfactsRead(Of)?\(/;
/** A read in code: a reader called, or a table named. */
const READ = /\b(codeFactsOf|waitingPoolsOf)\(|\b(code_facts|waiting_pools)\b/g;

/** The reads in a module's code, its comments left out. */
const readsIn = (module: string) =>
  text(module)
    .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
    .match(READ)?.length ?? 0;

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

describe('the kept facts’ readers (ADR-095, E17)', () => {
  const readers = sources(SRC)
    .filter((path) => READS.test(readFileSync(path, 'utf8')))
    .map((path) => relative(SRC, path));

  it('names every module that reads the kept facts: a count, or why not', () => {
    const unnamed = readers.filter(
      (module) => !COUNTS.has(module) && !NOT_A_COUNT.has(module),
    );

    // Named rather than counted: a failure says which module to decide.
    expect(unnamed.sort()).toEqual([]);
  });

  it('decides each count’s switch where it says, by factsRead', () => {
    const unswitched = [...COUNTS].filter(
      ([, { decides }]) => !SWITCH.test(text(decides)),
    );

    expect(unswitched).toEqual([]);
  });

  it('finds in each count’s module the reads it is listed with, so a reader added there is decided too', () => {
    const moved = [...COUNTS]
      .map(([module, { reads }]) => ({
        module,
        listed: reads,
        found: readsIn(module),
      }))
      .filter(({ listed, found }) => listed !== found);

    // A read added: behind the switch, as the others are, then counted.
    expect(moved).toEqual([]);
  });

  it('names a module on one list alone', () => {
    expect([...COUNTS.keys()].filter((key) => NOT_A_COUNT.has(key))).toEqual(
      [],
    );
  });

  /** An entry left after its module stopped reading is a decision nobody re-reads. */
  it('has no stale entries', () => {
    const reading = new Set(readers);
    const stale = [...COUNTS.keys(), ...NOT_A_COUNT.keys()].filter(
      (module) => !reading.has(module),
    );

    expect(stale).toEqual([]);
  });
});
