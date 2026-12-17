import { Client } from 'pg';

import { QueryCapture } from './capture';

// The lookup's own setting, as Drizzle sends it: the text, then its values.
const SETTING = {
  text: "select set_config('pg_trgm.word_similarity_threshold', $1, true)",
  values: ['0.3'],
};

describe('QueryCapture', () => {
  // eslint-disable-next-line @typescript-eslint/unbound-method
  const original = Client.prototype.query;

  beforeEach(() => {
    // No database: each query answers nothing, so only the capture runs.
    Object.defineProperty(Client.prototype, 'query', {
      value: vi.fn(),
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(Client.prototype, 'query', {
      value: original,
      writable: true,
      configurable: true,
    });
  });

  function send(client: Client, text: string, values: unknown[] = []) {
    // Drizzle's way: a config of the text alone, the values beside it.
    return (client.query as (config: unknown, values: unknown) => unknown)(
      { text },
      values,
    );
  }

  it('keeps the settings a statement ran under, for its transaction and its connection alone (#872)', async () => {
    const capture = new QueryCapture();
    capture.install();
    const lookup = new Client();
    const other = new Client();

    await capture.during('lookup: typo', async () => {
      await send(lookup, 'begin');
      await send(lookup, SETTING.text, SETTING.values);
      await send(lookup, 'select 1 where $1 <% name', ['fokus']);
      await send(other, 'select 2');
      await send(lookup, 'commit');
      await send(lookup, 'select 3');
    });

    const settingsOf = (text: string) =>
      capture.statements.find((statement) => statement.text === text)?.settings;

    expect(settingsOf('select 1 where $1 <% name')).toEqual([SETTING]);
    expect(settingsOf('select 2')).toEqual([]);
    expect(settingsOf('select 3')).toEqual([]);
  });
});
