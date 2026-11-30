import { parseArgs } from 'node:util';

import { isEmail } from 'class-validator';
import { DrizzleQueryError } from 'drizzle-orm';

import { ORGANIZATION_NAME_MAX_LENGTH } from '../common/dto/account-rules';
import { type Locale, SUPPORTED_LOCALES } from '../common/locales';

/**
 * What `npm run org:invite` was asked to do (ADR-078), and the checks on
 * what it is told, kept apart from the prompts and the database so each
 * is a unit test. Everything here speaks English: only the operator reads
 * it.
 */

export type Command =
  | { kind: 'help' }
  | { kind: 'list' }
  | { kind: 'revoke'; email?: string }
  | { kind: 'issue'; email?: string; name?: string; language?: Locale };

/** A command line or an answer the command cannot use, said as it is. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

/** The three languages, numbered as the prompt offers them. */
export const LANGUAGE_NAMES: Record<Locale, string> = {
  en: 'English',
  'fr-CA': 'Français',
  'zh-Hans': '简体中文',
};

export const HELP = `Invite someone to set up a new organization, as its Owner (ADR-078).

  npm run org:invite                  asks each question
  npm run org:invite -- --email a@b.example --name "Name"
                        [--language en | fr-CA | zh-Hans]
  npm run org:invite -- --list        waiting, ended and accepted
  npm run org:invite -- --revoke --email a@b.example

On one line, the language is English when --language is left out.
CLIENT_URL and DATABASE_URL may be given on the command line;
otherwise it asks. Neither is ever read from .env. Nothing is emailed:
it prints the link, and a message to send with it.
`;

/** The command line, after `--`. */
export function parseCommand(argv: string[]): Command {
  let values: {
    email?: string;
    name?: string;
    language?: string;
    list?: boolean;
    revoke?: boolean;
    help?: boolean;
  };
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        email: { type: 'string' },
        name: { type: 'string' },
        language: { type: 'string' },
        list: { type: 'boolean' },
        revoke: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    throw new UsageError(
      error instanceof Error ? error.message : String(error),
    );
  }

  if (values.help) return { kind: 'help' };
  if (values.list && values.revoke) {
    throw new UsageError('Choose --list or --revoke, not both.');
  }
  if (values.list) {
    if (values.email || values.name || values.language) {
      throw new UsageError('--list takes nothing else.');
    }
    return { kind: 'list' };
  }
  if (values.revoke) {
    if (values.name || values.language) {
      throw new UsageError('--revoke takes --email alone.');
    }
    return {
      kind: 'revoke',
      email:
        values.email === undefined ? undefined : checkedEmail(values.email),
    };
  }
  // English when left off a command line; asked only on a bare run (ADR-078).
  let language: Locale | undefined;
  if (values.language !== undefined) language = languageFrom(values.language);
  else if (values.email !== undefined || values.name !== undefined) {
    language = 'en';
  }
  return {
    kind: 'issue',
    email: values.email === undefined ? undefined : checkedEmail(values.email),
    name: values.name === undefined ? undefined : checkedName(values.name),
    language,
  };
}

/** An address as registration checks it, lowercased as the table keeps it. */
export function checkedEmail(input: string): string {
  const email = input.trim().toLowerCase();
  if (!isEmail(email) || email.length > 254) {
    throw new UsageError(`"${input.trim()}" is not an email address.`);
  }
  return email;
}

/** An organization's name, within registration's limits. */
export function checkedName(input: string): string {
  const name = input.trim();
  if (name.length < 1 || name.length > ORGANIZATION_NAME_MAX_LENGTH) {
    throw new UsageError(
      `The organization name needs 1 to ${ORGANIZATION_NAME_MAX_LENGTH} characters.`,
    );
  }
  return name;
}

/** A language by its number in the prompt, or by its tag. */
export function languageFrom(input: string): Locale {
  const answer = input.trim();
  const byNumber = SUPPORTED_LOCALES[Number(answer) - 1];
  if (/^\d$/.test(answer) && byNumber) return byNumber;
  const byTag = SUPPORTED_LOCALES.find(
    (tag) => tag.toLowerCase() === answer.toLowerCase(),
  );
  if (byTag) return byTag;
  throw new UsageError(
    `"${answer}" is not a language here: ${SUPPORTED_LOCALES.join(', ')}.`,
  );
}

/** The app's address, the links' start: http or https, no trailing slash. */
export function checkedClientUrl(input: string): string {
  const value = input.trim().replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new UsageError(
      `"${value}" is not an address, such as https://app.example.com.`,
    );
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new UsageError(`"${value}" must start with https:// or http://.`);
  }
  return value;
}

/** A Postgres connection string. Never printed: it holds the password. */
export function checkedDatabaseUrl(input: string): string {
  const value = input.trim();
  if (!/^postgres(ql)?:\/\/.+/.test(value)) {
    throw new UsageError(
      'That is not a database address: it starts with postgresql://.',
    );
  }
  return value;
}

/** Where the command will write, without the credentials: host / name. */
export function databaseTarget(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  return `${url.hostname} / ${url.pathname.replace(/^\//, '') || '(default)'}`;
}

/** The three names a database on this machine goes by. */
const THIS_MACHINE = new Set(['localhost', '127.0.0.1', '[::1]']);

function onThisMachine(databaseUrl: string): boolean {
  return THIS_MACHINE.has(new URL(databaseUrl).hostname);
}

/**
 * The address the command connects with (#733). An `sslmode` written in
 * it is kept: the operator's own word wins. A database on this machine
 * connects as it is, with no TLS. Any other server is checked:
 * `verify-full`, encrypted with its certificate's chain and name checked,
 * by that name since pg 9 reads `require` as encrypt-only. On the string,
 * whose parameters win over an `ssl` object beside it. A certificate that
 * cannot be checked stops the command; it never tries again without.
 */
export function connectionUrl(databaseUrl: string): string {
  if (new URL(databaseUrl).searchParams.has('sslmode')) return databaseUrl;
  if (onThisMachine(databaseUrl)) return databaseUrl;
  const joiner = !databaseUrl.includes('?')
    ? '?'
    : /[?&]$/.test(databaseUrl)
      ? ''
      : '&';
  return `${databaseUrl}${joiner}sslmode=verify-full`;
}

/**
 * How the command connects, read from the `ssl` settings pg parses from
 * the final address, so it says what the connection does whatever word
 * the address used; and, for a server not on this machine, a warning on
 * its own line when anything less than checked.
 */
export function connectionShown(
  ssl: unknown,
  databaseUrl: string,
): { line: string; warning: string | null } {
  const remote = !onThisMachine(databaseUrl);
  if (!ssl) {
    return {
      line: 'not encrypted',
      warning: remote
        ? 'Warning: not encrypted. The password and every row cross the network as they are.'
        : null,
    };
  }
  const options =
    typeof ssl === 'object' ? (ssl as Record<string, unknown>) : {};
  if (
    options.rejectUnauthorized === false ||
    typeof options.checkServerIdentity === 'function'
  ) {
    return {
      line: 'encrypted, server NOT checked',
      warning: remote
        ? 'Warning: the server is not checked, so the password goes to whichever server answers.'
        : null,
    };
  }
  return { line: 'encrypted, server checked', warning: null };
}

/** Node's codes for a certificate it cannot check, each read from a run. */
const CERTIFICATE_NOT_CHECKED = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ERR_TLS_CERT_ALTNAME_INVALID',
]);

const COPY_AGAIN =
  "Copy the External URL again from the database's Connect panel on Render.";

/** What to do for a reason, matched on what pg and Node return. */
function nextStep(code: string | undefined, message: string): string | null {
  if (code && CERTIFICATE_NOT_CHECKED.has(code)) {
    return "The server's certificate could not be checked. With ?sslmode=no-verify on the address it connects without the check, the server then not being checked.";
  }
  if (message.includes('connection timeout')) {
    return "The database's Access Control does not let this address in: add it there.";
  }
  if (code === '28P01' || code === 'ENOTFOUND') return COPY_AGAIN;
  return null;
}

/**
 * Why a query failed, and what to do, without the address or a query's
 * parameters (#733). Drizzle wraps a failed query in an error whose
 * message is the query and its parameters, the invited address among
 * them; pg's error, which holds the reason, is its `cause`. Walks down
 * past the wrappers to the first error that is not one; bounded, as
 * `findPgError` is, so a chain that never ends stops.
 */
export function failureOf(error: unknown): {
  reason: string;
  next: string | null;
} {
  let current: unknown = error;
  let wrapper: DrizzleQueryError | null = null;
  for (let depth = 0; depth < 5; depth += 1) {
    if (!(current instanceof DrizzleQueryError)) break;
    wrapper = current;
    current = current.cause;
  }
  if (current instanceof DrizzleQueryError || (wrapper && !current)) {
    return { reason: `Failed query: ${wrapper?.query}`, next: null };
  }
  const message = current instanceof Error ? current.message : String(current);
  const code =
    typeof current === 'object' && current !== null && 'code' in current
      ? String(current.code)
      : undefined;
  return {
    reason: code ? `${code} ${message}` : message,
    next: nextStep(code, message),
  };
}

/** A YYYY-MM-DD day as the command says it: 27 October 2026. */
export function longDay(day: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

/** A YYYY-MM-DD day in a list: 27 Oct 2026. */
export function shortDay(day: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

/** Whether an answer to a [y/N] question is yes; anything else is no. */
export function isYes(answer: string): boolean {
  return /^(y|yes)$/i.test(answer.trim());
}
