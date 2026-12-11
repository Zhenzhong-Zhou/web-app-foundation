import { getTableColumns } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { lentRecordUndoneHandOvers } from '../../database/schema';
import english from '../../i18n/en.json';

/** Each column's name as the file has it, the keys left out. */
function columnsOf(table: Parameters<typeof getTableColumns>[0]): string[] {
  return Object.values(getTableColumns(table))
    .map((column) => column.name)
    .filter(
      (name) => !['id', 'organization_id', 'lent_record_id'].includes(name),
    );
}

/**
 * The organization export's glossary (ADR-070) names each column a lent
 * record's undone steps keep, in the files that keep them (2nd 15): the
 * undone hand-overs' own columns, never "the same columns" as the record,
 * which has a place they do not; and the undo columns of the take-backs
 * and the closes.
 */
describe('the lent records glossary', () => {
  const glossary = english['organization.export.glossary.lentRecords'];

  it('names every column of the undone hand-overs, never the record’s for them, and the undo columns of the take-backs and the closes', () => {
    for (const column of columnsOf(lentRecordUndoneHandOvers)) {
      expect(glossary, column).toContain(column);
    }
    expect(glossary).not.toContain('the same columns');
    // Each file's own words, up to the next file named.
    for (const file of [
      'lent_record_take_backs.csv',
      'lent_record_closes.csv',
    ]) {
      const said = glossary.split(file)[1]?.split('.csv')[0] ?? '';
      const undo =
        file === 'lent_record_take_backs.csv'
          ? ['undone_at', 'undone_by', 'undo_reason']
          : ['the same three'];
      for (const words of undo) expect(said, file).toContain(words);
    }
  });
});
