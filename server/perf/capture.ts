import { Client } from 'pg';

export interface Captured {
  probe: string;
  text: string;
  values: unknown[];
  /**
   * The settings in force when it ran: each `set_config` sent before it in
   * its own transaction, which the plan check replays in the explain's, or
   * a close-match probe would be explained at the default threshold, not
   * the one the lookup sets (#872).
   */
  settings: { text: string; values: unknown[] }[];
}

/**
 * Records the SQL the real services send, so the plan check explains the
 * queries the app runs rather than copies of them.
 *
 * A copy written into a script agrees with itself while the service drifts
 * away from it; the recorded text cannot. Every query, pooled or inside a
 * transaction, goes through pg's Client#query, so wrapping that one method
 * sees them all. Only reads are kept: begin and commit are not queries, and
 * the advisory locks some reads take are not what an index would serve.
 *
 * For this script's process only, never imported by the app.
 */
export class QueryCapture {
  private probe: string | null = null;
  readonly statements: Captured[] = [];
  /**
   * How many statements each probe sent, of every kind: its reads are kept
   * above, its writes only counted (a save's statements, ADR-099's CS19a).
   * Transaction control is no statement of the probe's.
   */
  readonly sent = new Map<string, number>();
  /** Each connection's open transaction, and the settings sent in it. */
  private readonly inForce = new WeakMap<
    Client,
    { text: string; values: unknown[] }[]
  >();

  install(): void {
    // Unbound on purpose: it is called below with apply(this, …).
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = Client.prototype.query as (
      this: Client,
      ...args: unknown[]
    ) => unknown;
    const record = (client: Client, config: unknown, values: unknown) =>
      this.record(client, config, values);

    // strictBindCallApply is off in this repo, so apply() returns any;
    // holding it as unknown keeps that any from leaking out of the wrapper.
    function query(this: Client, ...args: unknown[]): unknown {
      record(this, args[0], args[1]);
      const result: unknown = original.apply(this, args);
      return result;
    }

    // Defined rather than assigned: pg types query() as a dozen overloads,
    // which no plain wrapper matches, and casting to them is either flagged
    // as unnecessary or rejected depending on the return type. The runtime
    // only needs the method replaced.
    Object.defineProperty(Client.prototype, 'query', {
      value: query,
      writable: true,
      configurable: true,
    });
  }

  /** Records what `fn` sends, under the probe's name. */
  async during<T>(probe: string, fn: () => Promise<T>): Promise<T> {
    this.probe = probe;
    try {
      return await fn();
    } finally {
      this.probe = null;
    }
  }

  private record(client: Client, config: unknown, values: unknown) {
    const query =
      typeof config === 'string'
        ? { text: config, values }
        : (config as { text?: string; values?: unknown } | null);
    // Drizzle passes the parameters as query()'s second argument, beside a
    // config object that carries only the text, so both places are read.
    const params = Array.isArray(query?.values) ? query.values : values;
    const sent = Array.isArray(params) ? (params as unknown[]) : [];

    this.follow(client, query?.text ?? '', sent);
    if (!this.probe) return;

    if (
      query?.text &&
      !/^\s*(begin|commit|rollback|start transaction|savepoint|release)\b/i.test(
        query.text,
      )
    ) {
      this.sent.set(this.probe, (this.sent.get(this.probe) ?? 0) + 1);
    }

    // A union of parenthesised selects opens with "(", as Home's totals
    // do; read as a select, or the plan check would never see it.
    if (!query?.text || !/^[\s(]*(select|with)\b/i.test(query.text)) return;
    if (/pg_advisory/i.test(query.text)) return;

    this.statements.push({
      probe: this.probe,
      text: query.text,
      values: sent,
      settings: [...(this.inForce.get(client) ?? [])],
    });
  }

  /**
   * Keeps each connection's settings for as long as its transaction: a
   * `set_config(…, true)` holds until the commit or the rollback, and
   * only on the connection that sent it.
   */
  private follow(client: Client, text: string, values: unknown[]) {
    if (/^\s*(begin|start transaction)\b/i.test(text)) {
      this.inForce.set(client, []);
    } else if (/^\s*(commit|rollback|end)\s*;?\s*$/i.test(text)) {
      this.inForce.delete(client);
    } else if (/^\s*select\s+set_config\s*\(/i.test(text)) {
      this.inForce.get(client)?.push({ text, values });
    }
  }
}
