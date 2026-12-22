#!/usr/bin/env node
/**
 * A demo organization, filled through the application's own API, signed
 * in as its Owner as a person would be (ADR-100).
 *
 *     node scripts/demo-load.mjs --site https://<the site> --email <owner> --org "<its name>"
 *     node scripts/demo-load.mjs --site https://<the site> --email <owner> --org "<its name>" --yes
 *     node scripts/demo-load.mjs --api http://localhost:3000 --email <owner> --org "<its name>" --password-stdin
 *
 * --site is the address people open, the API under its /api, as the
 * client reaches it; --api is the API itself. --data names another file
 * in the set's shape than scripts/demo-set.json. --help says each flag.
 *
 * The password: typed at a hidden prompt at a terminal, or the first
 * line of standard input with --password-stdin; never on the command
 * line, in a file or in the environment, and never echoed, printed,
 * logged or kept past the sign-in.
 *
 * It signs in (POST /v1/auth/login), the session's cookie kept in memory;
 * reads the organization's name and the person's roles where the client
 * reads them (GET /v1/auth/me, GET /v1/account/membership); and at the
 * end signs out (POST /v1/auth/logout), after a stop too, closing its
 * session. A sign-in whose answer was lost leaves a session that ends by
 * itself after 2 idle hours: it is sent again, and the first one's cookie
 * never came, so no sign-out can reach it (session.service.ts,
 * UNKEPT_IDLE_MS).
 *
 * Without --yes it is a dry run: it reads, so its list says what exists
 * and would be passed over, and sends no write but the sign-in and the
 * sign-out. With --yes it makes each row, a line each.
 *
 * The set, scripts/demo-set.json or the file --data names (R9): a
 * currency, a registered address and a tax number, and lists of tax codes,
 * places, items, partners, opening stock, reorder points, purchases,
 * sales, invoices, licences, recipes, production runs, customers' returns,
 * returns to suppliers, loans, borrowed goods, consignments and count
 * sheets, each optional, so a company's file of items, places, partners and opening
 * stock alone loads too (W1). A partner may carry a billing address, and
 * an opening stock's row its cost. A place is named by its path, its code
 * after its parent's (MAIN/A-01); an item, a partner, an order and a
 * production run by their code or reference; a tax code by its name; an
 * invoice by the file's closed sale whose shipment it bills; a licence by
 * its number; a recipe by the item it makes; a customer's return by the
 * file's closed sale and its reason, a return to a supplier by its number
 * on the file's closed purchase; a loan, a consignment and borrowed goods
 * by the reference they carry as their partner's, a store's report by its
 * number; a count sheet by its place, one with nothing inside it, and its
 * lines by item and lot. A run is of an item the file's recipes make, at a place with
 * nothing inside it (ADR-024), its components picked from one place and
 * each override's item from its own. Days are counted from the run's day,
 * the organization's (expiresInDays, expectedInDays, backInDays,
 * reportInDays), a day back or a report's never before it, since the
 * server refuses a past day; a lot's "soon" is half the organization's
 * Expiring soon days, so Home counts it. The file's shape is checked whole
 * before the first request, each wrong field named with its place in the
 * file (setWrong); a name the file uses that neither it nor the
 * organization holds stops the run after the reads, before its first
 * write.
 *
 * The writes, in this order, through the routes the screens use (R6): the
 * base currency, the registered address and the tax number, each only
 * where none is set (W2); the tax codes; the places, a parent before what
 * is inside it; the items; the partners; a billing address on each partner
 * the file gives one, where it has no billing address, since an invoice
 * is issued only to one; the opening stock, as Receive stock with no
 * order and Opening stock its reason, each row's cost after it (W4); the
 * reorder points; the purchases; the sales; the invoices (W3); the
 * licences (W7); the recipes, each promoted, naming its licence where the
 * file gives one (W5, W6); the production runs (W5, W6);
 * the customers' returns, each authorized, its goods received where the
 * file says and joined to it, left open (W8); the returns to suppliers,
 * each raised and shipped back from where the goods are, as the server
 * proposes, no answer recorded (W9); the loans, each raised and handed
 * over from its place, the lots as the server proposes them (W10); the
 * goods borrowed, never in stock (W11); the consignments, each raised and
 * handed over as a loan is, then each report of what its store sold
 * through the run's day, at the file's prices (W12); last, so no write
 * moves what was counted, the count sheets (ADR-101, R13), each started,
 * its lines counted as the file says, a line it leaves out not counted,
 * finished and submitted. Each is passed over
 * where it exists (R4): a tax code by its name, a place by its path, an
 * item and a partner by their code, opening stock where the item holds
 * stock at that place, a cost where the stock no longer waits for one, a
 * reorder point already set, an order by its reference, an invoice by its
 * shipment, a licence by its number, a recipe by the item it makes, the
 * one in use or else a draft, which is promoted, a run by its reference, a
 * customer's return by its sale and its reason whole, the latest not
 * cancelled, so a return a person raised on the sale is never taken for
 * it, a return to a supplier by its number, a lent or borrowed record by
 * the reference it carries, a report by its number, a count sheet by its
 * place, the latest there not cancelled, since a sheet carries no
 * reference of ours. A sheet found open goes on from its status only where
 * every count on it is the file's, so a person's own count is never
 * submitted for them. A run found goes on
 * from its status, as an order does: one planned is released, its
 * components moved to where it is made, each from its place, the lots as
 * the server takes them, earliest expiry first; one released that the file
 * closes records what its output still lacks into the file's lot, by the
 * latest day the server gives a new batch, never twice, then closes with
 * what was planned as used. An order found goes on from its status: a
 * draft is confirmed; a confirmed purchase receives what each planned lot
 * still lacks, never twice; a sale ships, where nothing has shipped, by
 * its latest pick list, printing one first, with the signed-in person's
 * name as Picked by; an order received or shipped in full is closed. An
 * order whose status in the file is draft or confirmed goes no further. An
 * invoice is made from the sale's first shipment that stands, with the
 * file's tax code on every line; one issued in the file is issued on the
 * run's day, a draft found going on to it. A customer's return found open
 * receives what each line still lacks, a tracked line by the lots that
 * shipped, earliest expiry first; a return to a supplier found open is
 * shipped back; a lent record found to hand over is handed over. Every
 * write tried again after a dropped connection or a 502, 503 or 504 first
 * reads its row again, by the look-up a second run uses, and sends only
 * what is still missing (again); a 429 is sent again as it is. But a write
 * answered 504 stops the run, saying to run it again in a minute, since
 * the server may still be doing it when the look-up reads, unless it is
 * keyed: a create that a unique index, named beside the mark, holds to
 * one, as a tax code, a place, an item, a partner, a reorder point, a
 * licence and a shipment's invoice are (keyed, W13). So a create no unique
 * index holds to one stops after a 504; after a dropped connection, a 502
 * or a 503 it looks again and sends what is missing.
 *
 * Every request goes one way (connect): at most 90 a minute on each
 * route, its method and path pattern, under the live site's 100; a 429
 * waits as its Retry-After says, 60 seconds when it says nothing, five
 * times at most; a 502, 503, 504 or a dropped connection is tried again
 * after 2, 4, 8, 16 and 32 seconds; any other refusal stops the run at
 * once, printing the route, the status and the refusal's own message. A
 * redirect stops it too, naming where it leads, so the password goes
 * nowhere but the address given.
 *
 * It refuses, sending nothing, a flag missing, empty, unknown or not
 * usable, with the usage line, plain http among them but to localhost,
 * 127.0.0.1 and ::1, since it would carry the password unencrypted. It
 * refuses, before its first write, an organization whose name does not
 * hold the word Demo, in any case, or that --org does not name exactly
 * (the guard, R2). It can call no route that makes an account or uploads
 * a file (NEVER, R7).
 *
 * It ends with the counts by kind, the address to open and a last line,
 * DONE or STOPPED: <why>, exiting 0 or 1.
 *
 * Node's own modules only. Its tests, in demo-load.test.mjs, run it
 * against a stand-in API on a free port: `node --test scripts/`.
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** The set it loads unless --data names another file. */
const SET = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "demo-set.json",
);

export const USAGE =
  'Usage: node scripts/demo-load.mjs (--site <address> | --api <address>) --email <owner> --org "<name>" [--yes] [--data <file>] [--password-stdin]';

const HELP = `${USAGE}

  --site <address>   the address people open, as https://<the site>; its API is under /api
  --api <address>    the API itself, as http://localhost:3000
  --email <owner>    the email the Owner signs in with
  --org "<name>"     the organization's name, exactly; it must hold the word Demo
  --yes              write; without it, a dry run that reads and writes nothing
  --data <file>      another file in the set's shape than scripts/demo-set.json
  --password-stdin   the password from standard input's first line, not a hidden prompt
  --help             this
`;

/**
 * The script's own name, sent with every request, the same each run: the
 * account's sign-ins keep it, and since a sign-in is emailed only from a
 * user agent the account has not signed in with before, a run within 90
 * days of the last one sends no email: the server forgets a sign-in's
 * browser after 90 days (account-event.service.ts, RETENTION_MS).
 */
export const USER_AGENT = "demo-load (web-app-foundation, ADR-100)";

/** The requests on one route in a minute: under the live site's 100 (ADR-011). */
export const PER_MINUTE = 90;
const MINUTE = 60_000;

/** The seconds waited before each new try after a 502, 503, 504 or a dropped connection. */
const BACKOFF = [2, 4, 8, 16, 32];

/** A 429's wait in seconds when its Retry-After says nothing, and the most waits on one request. */
const SLOW_DOWN = 60;
const SLOWED_AT_MOST = 5;

const TRIED_AGAIN = new Set([502, 503, 504]);

/** The sign-in and the sign-out: the writes a dry run sends. */
const SIGN_IN = "/v1/auth/login";
const SIGN_OUT = "/v1/auth/logout";

/**
 * The paths it never calls, by any method (R7): what makes an account,
 * by registration or invitation, and what uploads a file or puts an
 * image on an item.
 */
const NEVER = [
  [/^\/v1\/auth\/register$/, "makes an account"],
  [/^\/v1\/invitations(?:\/|$)/, "invites, which makes an account"],
  [/^\/v1\/files(?:\/|$)/, "uploads a file"],
  [/^\/v1\/account\/photo$/, "uploads a photo"],
  [/^\/v1\/products\/[^/]+\/images(?:\/|$)/, "puts an image on an item"],
];

/** Why the path may never be called, or null when it may. */
export function neverCalled(path) {
  const found = NEVER.find(([pattern]) => pattern.test(path));
  return found ? found[1] : null;
}

/** What ends a run before its end: its message follows STOPPED:. */
class Stop extends Error {}

/** Real time; the tests give their own, whose waits take none. */
const REAL_TIME = { now: () => Date.now(), sleep: (ms) => delay(ms) };

/** The hosts plain http may reach: this machine's own, where nothing crosses a network. */
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * An http or https address, without its trailing slashes, and whether
 * it is plain http to another machine, which would carry the password
 * unencrypted; or null.
 */
function webAddress(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return {
    address: `${url.origin}${url.pathname.replace(/\/+$/, "")}`,
    unencrypted: url.protocol === "http:" && !LOOPBACK.has(url.hostname),
  };
}

/** Whether a file is there to read. */
function isFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/**
 * The run's options from its arguments, or { wrong }, each thing wrong
 * with them a sentence, or { help }.
 */
function optionsFrom(argv) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      strict: true,
      options: {
        site: { type: "string" },
        api: { type: "string" },
        email: { type: "string" },
        org: { type: "string" },
        yes: { type: "boolean" },
        data: { type: "string" },
        "password-stdin": { type: "boolean" },
        help: { type: "boolean" },
      },
    }));
  } catch (error) {
    return { wrong: [error.message] };
  }
  if (values.help) return { help: true };

  const wrong = [];
  const given = ["site", "api"].filter((flag) => values[flag] !== undefined);
  let address = null;
  if (given.length === 0) {
    wrong.push("Give the site's address with --site, or the API's with --api.");
  } else if (given.length === 2) {
    wrong.push("Give --site or --api, not both.");
  } else {
    const [flag] = given;
    const web = webAddress(values[flag]);
    if (!web) {
      wrong.push(`--${flag} ${values[flag]} is not an http or https address.`);
    } else if (web.unencrypted) {
      wrong.push(
        `--${flag} ${values[flag]} sends the password unencrypted: give its https address. Plain http is for localhost, 127.0.0.1 and ::1 alone.`,
      );
    } else {
      address = web.address;
    }
  }
  if (!values.email?.trim()) {
    wrong.push("Give the email the Owner signs in with, by --email.");
  }
  if (!values.org?.trim()) {
    wrong.push(
      'Give the organization\'s name, exactly as it is, by --org "<name>".',
    );
  }

  const file = values.data === undefined ? SET : path.resolve(values.data);
  let data;
  if (!isFile(file)) {
    wrong.push(
      values.data === undefined
        ? `No set at ${path.relative(process.cwd(), SET)}: name a file by --data.`
        : `--data ${values.data}: no such file.`,
    );
  } else {
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
      const shown = path.relative(process.cwd(), file);
      wrong.push(...setWrong(data).map((line) => `${shown}, ${line}`));
    } catch (error) {
      wrong.push(`${file} is not JSON: ${error.message}`);
    }
  }
  if (wrong.length > 0) return { wrong };

  return {
    api: values.site === undefined ? address : `${address}/api`,
    open: values.site === undefined ? null : `${address}/`,
    email: values.email.trim(),
    org: values.org,
    dryRun: !values.yes,
    data,
    passwordStdin: Boolean(values["password-stdin"]),
  };
}

/**
 * The password: standard input's first line with --password-stdin, or
 * typed at a hidden prompt where there is a terminal.
 */
async function passwordFrom(options, { stdin, stderr }) {
  if (options.passwordStdin) {
    const lines = readline.createInterface({
      input: stdin,
      crlfDelay: Infinity,
    });
    let first = "";
    for await (const line of lines) {
      first = line;
      break;
    }
    if (!first) {
      throw new Stop(
        "Standard input's first line holds no password, so nothing was sent.",
      );
    }
    return first;
  }
  if (!stdin.isTTY) {
    throw new Stop(
      "No terminal to type the password at: give it as standard input's first line, with --password-stdin.",
    );
  }
  const typed = await typedHidden(`Password for ${options.email}: `, {
    stdin,
    stderr,
  });
  if (!typed) throw new Stop("No password typed, so nothing was sent.");
  return typed;
}

/**
 * A line typed at the terminal with nothing echoed: the terminal raw,
 * each key read, Backspace taking one back; Ctrl-C or Ctrl-D stops, and
 * an arrow's escape is dropped.
 */
function typedHidden(prompt, { stdin, stderr }) {
  return new Promise((resolve, reject) => {
    let typed = "";
    const end = (then) => {
      stdin.off("data", key);
      stdin.setRawMode(false);
      stdin.pause();
      stderr.write("\n");
      then();
    };
    const key = (chunk) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return end(() => resolve(typed));
        if (char === "\u0003" || char === "\u0004") {
          return end(() =>
            reject(new Stop("Stopped at the password, so nothing was sent.")),
          );
        }
        if (char === "\u001b") return;
        if (char === "\u007f" || char === "\b") {
          typed = [...typed].slice(0, -1).join("");
        } else if (char >= " ") {
          typed += char;
        }
      }
    };
    stderr.write(prompt);
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.on("data", key);
    stdin.resume();
  });
}

/** The seconds a 429's Retry-After asks for, as seconds or a date. */
function retryAfter(header) {
  if (header === null) return SLOW_DOWN;
  if (/^\d+$/.test(header.trim())) return Number(header);
  const at = Date.parse(header);
  return Number.isNaN(at)
    ? SLOW_DOWN
    : Math.max(0, Math.ceil((at - Date.now()) / 1000));
}

/** A refusal's own message, as the API's body gives it, with its reference. */
function messageOf(body, response) {
  const message = Array.isArray(body?.message)
    ? body.message.join(" ")
    : typeof body?.message === "string"
      ? body.message
      : response.statusText || "no message given";
  return body?.requestId ? `${message} (reference ${body.requestId})` : message;
}

/** A failed fetch's own reason, as Node gives it. */
const reasonOf = (error) =>
  error.cause?.code ?? error.cause?.message ?? error.message;

/**
 * The one way every request goes, to the API at base: paced, waiting and
 * trying again as the answer asks, the session's cookie kept in memory.
 * A refusal throws a Stop that names the route, the status and the
 * refusal's message. In a dry run, a write but the sign-in and the
 * sign-out throws before it is sent.
 */
function connect(base, { clock = REAL_TIME, say, dryRun }) {
  const cookies = new Map();
  const recent = new Map();

  /** Waits until the route has had fewer than PER_MINUTE requests in a minute. */
  async function pace(route) {
    for (;;) {
      const times = (recent.get(route) ?? []).filter(
        (at) => at > clock.now() - MINUTE,
      );
      recent.set(route, times);
      if (times.length < PER_MINUTE) {
        times.push(clock.now());
        return;
      }
      const wait = times[0] + MINUTE - clock.now();
      say(
        `Waiting ${Math.ceil(wait / 1000)} s: ${PER_MINUTE} requests a minute on ${route}, under the site's limit.`,
      );
      await clock.sleep(wait);
    }
  }

  /** The cookies an answer sets, kept, and those it clears, dropped. */
  function keep(response) {
    for (const header of response.headers.getSetCookie()) {
      const [pair, ...attributes] = header.split(";");
      const at = pair.indexOf("=");
      if (at < 1) continue;
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      const expires = attributes
        .map((attribute) => /^\s*expires\s*=(.*)$/i.exec(attribute)?.[1])
        .find(Boolean);
      if (!value || (expires && Date.parse(expires) <= Date.now())) {
        cookies.delete(name);
      } else {
        cookies.set(name, value);
      }
    }
  }

  /** The answer's JSON, or a Stop for a refusal, a redirect or no JSON. */
  async function answerOf(route, response) {
    const text = await response.text();
    if (response.status >= 300 && response.status < 400) {
      throw new Stop(
        `${route} answered ${response.status}, a redirect to ${response.headers.get("location") ?? "an address it does not give"}: give that address instead.`,
      );
    }
    let body;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = null;
    }
    if (!response.ok) {
      throw new Stop(
        `${route} answered ${response.status}: ${messageOf(body, response)}`,
      );
    }
    if (body === null) {
      throw new Stop(
        `${route} answered ${response.status} with no JSON, so ${base} may not be the API: --site takes the address people open, --api the API itself.`,
      );
    }
    return body;
  }

  /**
   * The request, sent as the header above says, and its answer's JSON.
   * After a dropped connection, a 502, 503 or 504, the first try may have
   * been done though its answer was lost; a 429 was not, and is sent
   * again as it is. So every write but the sign-in and the sign-out gives
   * again, which reads the row after the wait by the look-up a second run
   * uses, and answers { found }, an answer to take in place of the
   * write's when nothing is missing; { body }, what is still missing, to
   * send instead; or {}, to send the write again as it is. A 504 on a
   * write stops the run, since the server may still be doing it and a
   * look-up that reads before it lands would send it again; but a write
   * that gives keyed, the unique index that refuses a second one, is tried
   * again as after a 502. So a create no unique index holds to one stops
   * after a 504, and after a dropped connection, a 502 or a 503 looks
   * again and sends what is missing.
   */
  async function send(
    method,
    pattern,
    { params = {}, query, body, again, keyed } = {},
  ) {
    const route = `${method} ${pattern}`;
    const path = pattern.replace(/\{(\w+)\}/g, (_, name) => {
      if (params[name] === undefined) {
        throw new Error(`${route} needs its ${name}.`);
      }
      return encodeURIComponent(params[name]);
    });
    const never = neverCalled(path);
    if (never) {
      throw new Stop(
        `${route} ${never}, which this script never does (ADR-100, R7).`,
      );
    }
    const write = method !== "GET" && path !== SIGN_IN && path !== SIGN_OUT;
    if (dryRun && write) {
      throw new Error(`${route} is a write, and a dry run sends none.`);
    }
    if (write && again === undefined) {
      throw new Error(
        `${route} gives no way to look for what a lost answer made (again), so it is never sent.`,
      );
    }
    /** After an unclear failure: the answer found, or undefined to send again, perhaps less. */
    const afterUnclear = async () => {
      const next = (await again?.()) ?? {};
      if ("found" in next) return next;
      if (next.body !== undefined) body = next.body;
      return undefined;
    };
    const address = `${base}${path}${query ? `?${new URLSearchParams(query)}` : ""}`;

    let slowed = 0;
    let failed = 0;
    for (;;) {
      await pace(route);
      let response;
      try {
        response = await fetch(address, {
          method,
          redirect: "manual",
          headers: {
            accept: "application/json",
            "user-agent": USER_AGENT,
            "x-requested-with": "XMLHttpRequest",
            ...(cookies.size > 0
              ? {
                  cookie: [...cookies]
                    .map(([name, value]) => `${name}=${value}`)
                    .join("; "),
                }
              : {}),
            ...(body === undefined
              ? {}
              : { "content-type": "application/json" }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (error) {
        if (failed === BACKOFF.length) {
          throw new Stop(
            `${route} could not reach ${base}, ${failed + 1} tries: ${reasonOf(error)}`,
          );
        }
        const wait = BACKOFF[failed++];
        say(
          `${route}: the connection dropped (${reasonOf(error)}); trying again in ${wait} s, ${failed} of ${BACKOFF.length}.`,
        );
        await clock.sleep(wait * 1000);
        const found = await afterUnclear();
        if (found) return found.found;
        continue;
      }
      keep(response);

      if (response.status === 429 && slowed < SLOWED_AT_MOST) {
        slowed++;
        await response.body?.cancel();
        const wait = retryAfter(response.headers.get("retry-after"));
        say(`Waiting ${wait} s: the site asked to slow down, on ${route}.`);
        await clock.sleep(wait * 1000);
        continue;
      }
      if (response.status === 504 && write && !keyed) {
        await response.body?.cancel();
        throw new Stop(
          `${route} answered 504: the server may still be doing it, and no unique key keeps it from being done twice, so it is not sent again. Run the same command again in a minute: it passes over what was done and goes on.`,
        );
      }
      if (TRIED_AGAIN.has(response.status) && failed < BACKOFF.length) {
        await response.body?.cancel();
        const wait = BACKOFF[failed++];
        say(
          `${route} answered ${response.status}: trying again in ${wait} s, ${failed} of ${BACKOFF.length}.`,
        );
        await clock.sleep(wait * 1000);
        const found = await afterUnclear();
        if (found) return found.found;
        continue;
      }
      return answerOf(route, response);
    }
  }

  return {
    read: (pattern, options) => send("GET", pattern, options),
    write: (method, pattern, options) => send(method, pattern, options),
    signIn: (email, password) =>
      send("POST", SIGN_IN, {
        body: { email, password, keepSignedIn: false },
      }),
    /** Signs out where a session is held; whether one was. */
    async signOut() {
      if (cookies.size === 0) return false;
      try {
        await send("POST", SIGN_OUT);
      } finally {
        cookies.clear();
      }
      return true;
    },
  };
}

/** The word Demo, in any case, on its own: not inside another word. */
const DEMO = /(?<![\p{L}\p{N}])demo(?![\p{L}\p{N}])/iu;

/**
 * Each part of the guard (R2) the organization fails: its name holds the
 * word Demo, and --org gives that name exactly.
 */
function guardFails(name, org) {
  const fails = [];
  if (!DEMO.test(name)) {
    fails.push(
      `its name, "${name}", does not hold the word Demo: if it is a demo, give its name the word in the app first`,
    );
  }
  if (org !== name) {
    fails.push(
      `--org "${org}" is not its name, "${name}", exactly: give it as it is`,
    );
  }
  return fails;
}

/** Who is signed in, where, and with which roles, as the client reads them. */
async function signedIn(api) {
  const session = await api.read("/v1/auth/me");
  if (!session.organization) {
    throw new Stop(
      `${session.user.email} belongs to no organization, so there is none to fill. Nothing was written.`,
    );
  }
  const membership = await api.read("/v1/account/membership");
  return {
    name: session.user.name,
    email: session.user.email,
    organization: session.organization.name,
    timeZone: session.organization.timeZone,
    /** When a lot counts as Expiring soon here (ADR-060). */
    expiryWarningDays: session.organization.branding.expiryWarningDays,
    roles: membership.roles.map((role) => role.name),
  };
}

/**
 * The run's lines and counts: each row made, or that a dry run would
 * make, and each passed over, by kind in the order first met.
 */
class Report {
  #kinds = new Map();

  constructor(say, dryRun) {
    this.say = say;
    this.dryRun = dryRun;
  }

  #count(kind) {
    if (!this.#kinds.has(kind)) this.#kinds.set(kind, { made: 0, over: 0 });
    return this.#kinds.get(kind);
  }

  made(kind, label) {
    this.#count(kind).made++;
    this.say(`${this.dryRun ? "Would make" : "Made"} ${kind} ${label}`);
  }

  passedOver(kind, label) {
    this.#count(kind).over++;
    this.say(`Passed over ${kind} ${label}: it exists`);
  }

  counts() {
    if (this.#kinds.size === 0)
      return ["Nothing made, and nothing passed over."];
    return [...this.#kinds].map(
      ([kind, { made, over }]) =>
        `${kind}: ${made} ${this.dryRun ? "to make" : "made"}, ${over} passed over`,
    );
  }
}

/** A quantity or a price as the API takes them: a decimal string, four places at most (ADR-025). */
const DECIMAL = /^\d{1,14}(?:\.\d{1,4})?$/;
const SCALE = 10_000n;

/** A decimal string in ten-thousandths, so sums stay exact. */
function units(text) {
  const [whole, part = ""] = text.split(".");
  return BigInt(whole) * SCALE + BigInt(part.padEnd(4, "0"));
}

/** Ten-thousandths as a decimal string again, as "12" or "2.5". */
function decimal(amount) {
  const part = String(amount % SCALE)
    .padStart(4, "0")
    .replace(/0+$/, "");
  return part ? `${amount / SCALE}.${part}` : `${amount / SCALE}`;
}

/** Whether an amount the API gives, as "12.0000", is above nothing. */
const positive = (text) => !text.startsWith("-") && /[1-9]/.test(text);

/** The day in a time zone, as YYYY-MM-DD (ADR-052). */
const dayIn = (timeZone, at) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);

/** The day so many days after another, as YYYY-MM-DD. */
function daysAfter(day, count) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Each field's check, null where it is right; a list's is { rows }. */
const text = (most) => (value) =>
  typeof value === "string" && value.trim() !== "" && value.length <= most
    ? null
    : `not text of 1 to ${most} characters`;
/** A value a later run finds its row by: never a space at either end, which the server trims. */
const key = (most) => (value) =>
  text(most)(value) ??
  (value.trim() === value
    ? null
    : "starts or ends with a space, which the server trims, so a later run would not find it again");
const oneOf = (values) => (value) =>
  values.includes(value) ? null : `not one of ${values.join(", ")}`;
const yesNo = (value) =>
  typeof value === "boolean" ? null : "not true or false";
const quantity = (value) =>
  typeof value === "string" && DECIMAL.test(value) && units(value) > 0n
    ? null
    : 'not a quantity above 0 as text, as "12" or "2.5"';
const price = (value) =>
  typeof value === "string" && DECIMAL.test(value)
    ? null
    : 'not a price as text, as "4.20" or "0"';
const countOf = (value) =>
  typeof value === "string" && DECIMAL.test(value)
    ? null
    : 'not a count as text, as "12" or "0"';
const days = (value) =>
  Number.isInteger(value) && Math.abs(value) <= 3650
    ? null
    : "not a whole number of days from the run's day, 3650 at most either way";
const expiry = (value) =>
  value === "soon" || days(value) === null
    ? null
    : `not a whole number of days from the run's day, or "soon"`;
/** A day the server takes as not past: the run's or later (assertNotPast). */
const ahead = (value) =>
  Number.isInteger(value) && value >= 0 && value <= 3650
    ? null
    : "not a whole number of days after the run's day, from 0 to 3650";
const currencyCode = (value) =>
  typeof value === "string" && /^[A-Z]{3}$/.test(value)
    ? null
    : 'not a currency\'s three capitals, as "CAD"';
const countryCode = (value) =>
  typeof value === "string" && /^[A-Z]{2}$/.test(value)
    ? null
    : 'not a country\'s two capitals, as "CA"';
const rate = (value) =>
  typeof value === "string" &&
  /^\d{1,3}(?:\.\d{1,4})?$/.test(value) &&
  units(value) <= units("100")
    ? null
    : 'not a rate from 0 to 100 percent as text, as "5" or "7.5"';

/** Each field of a row: its check, and whether it is needed; a list's is { rows }, an object's { fields }. */
const RECEIPT = {
  place: [text(200), true],
  quantity: [quantity, true],
  lot: [key(64)],
  expiresInDays: [expiry],
};
/** An address, as both the organization's and a partner's take it. */
const ADDRESS = {
  line1: [text(200), true],
  line2: [text(200)],
  city: [text(100)],
  region: [text(100)],
  postalCode: [text(32)],
  country: [countryCode, true],
};
/** The items lent or consigned, each once, as a lent record takes them. */
const LENT_LINES = {
  rows: { item: [text(64), true], quantity: [quantity, true] },
};
const SET_SHAPE = {
  currency: [currencyCode],
  registeredAddress: [{ fields: ADDRESS }],
  taxNumber: [text(50)],
  taxCodes: [
    {
      rows: {
        name: [key(100), true],
        taxes: [{ rows: { name: [text(50), true], rate: [rate, true] } }],
      },
    },
  ],
  places: [
    {
      rows: {
        code: [key(64), true],
        name: [text(200), true],
        type: [oneOf(["site", "zone", "aisle", "shelf", "bin"]), true],
        in: [text(200)],
        available: [yesNo],
      },
    },
  ],
  items: [
    {
      rows: {
        code: [key(64), true],
        name: [text(200), true],
        type: [
          oneOf([
            "good",
            "material",
            "packaging",
            "sample",
            "supply",
            "equipment",
          ]),
          true,
        ],
        unit: [text(20)],
        lots: [yesNo],
      },
    },
  ],
  partners: [
    {
      rows: {
        code: [key(64), true],
        name: [text(200), true],
        customer: [yesNo],
        supplier: [yesNo],
        billingAddress: [{ fields: ADDRESS }],
      },
    },
  ],
  openingStock: [
    { rows: { item: [text(64), true], ...RECEIPT, cost: [price] } },
  ],
  reorderPoints: [
    { rows: { item: [text(64), true], point: [quantity, true] } },
  ],
  purchases: [
    {
      rows: {
        reference: [key(100), true],
        supplier: [text(64), true],
        status: [oneOf(["draft", "confirmed", "closed"]), true],
        expectedInDays: [days],
        lines: [
          {
            rows: {
              item: [text(64), true],
              quantity: [quantity, true],
              price: [price, true],
              receive: [{ rows: RECEIPT }],
            },
          },
          true,
        ],
      },
    },
  ],
  sales: [
    {
      rows: {
        reference: [key(100), true],
        customer: [text(64), true],
        status: [oneOf(["draft", "confirmed", "closed"]), true],
        expectedInDays: [days],
        from: [text(200)],
        lines: [
          {
            rows: {
              item: [text(64), true],
              quantity: [quantity, true],
              price: [price, true],
            },
          },
          true,
        ],
      },
    },
  ],
  invoices: [
    {
      rows: {
        sale: [text(100), true],
        taxCode: [text(100)],
        status: [oneOf(["draft", "issued"]), true],
      },
    },
  ],
  licences: [
    {
      rows: {
        number: [key(100), true],
        authority: [text(100), true],
        expiresInDays: [days],
      },
    },
  ],
  recipes: [
    {
      rows: {
        item: [text(64), true],
        quantity: [quantity, true],
        licence: [text(100)],
        lines: [
          { rows: { item: [text(64), true], quantity: [quantity, true] } },
          true,
        ],
      },
    },
  ],
  runs: [
    {
      rows: {
        reference: [key(100), true],
        item: [text(64), true],
        quantity: [quantity, true],
        at: [text(200), true],
        from: [text(200), true],
        overrides: [
          { rows: { item: [text(64), true], from: [text(200), true] } },
        ],
        status: [oneOf(["released", "closed"]), true],
        lot: [key(64)],
      },
    },
  ],
  customerReturns: [
    {
      rows: {
        sale: [text(100), true],
        reason: [key(500), true],
        to: [text(200), true],
        lines: [
          {
            rows: {
              item: [text(64), true],
              quantity: [quantity, true],
              resolution: [oneOf(["credit", "replace", "none"]), true],
            },
          },
          true,
        ],
      },
    },
  ],
  supplierReturns: [
    {
      rows: {
        number: [key(100), true],
        purchase: [text(100), true],
        lines: [
          {
            rows: {
              item: [text(64), true],
              quantity: [quantity, true],
              reason: [
                oneOf([
                  "damaged",
                  "wrong_item",
                  "too_many",
                  "expired_or_quality",
                  "recalled",
                ]),
                true,
              ],
              answerWanted: [oneOf(["credit", "replace", "none"]), true],
            },
          },
          true,
        ],
      },
    },
  ],
  loans: [
    {
      rows: {
        reference: [key(100), true],
        partner: [text(64), true],
        purpose: [oneOf(["try_or_use", "show", "repair"]), true],
        backInDays: [ahead, true],
        from: [text(200), true],
        lines: [LENT_LINES, true],
      },
    },
  ],
  borrowed: [
    {
      rows: {
        reference: [key(100), true],
        partner: [text(64), true],
        purpose: [oneOf(["to_use", "repair_or_test", "to_show"]), true],
        backInDays: [ahead, true],
        lines: [
          {
            rows: {
              item: [text(64)],
              description: [text(200)],
              quantity: [quantity, true],
              place: [text(200), true],
            },
          },
          true,
        ],
      },
    },
  ],
  consignments: [
    {
      rows: {
        reference: [key(100), true],
        partner: [text(64), true],
        reportInDays: [ahead, true],
        from: [text(200), true],
        lines: [LENT_LINES, true],
        reports: [
          {
            rows: {
              number: [key(100), true],
              lines: [
                {
                  rows: {
                    item: [text(64), true],
                    quantity: [quantity, true],
                    price: [price, true],
                  },
                },
                true,
              ],
            },
          },
        ],
      },
    },
  ],
  countSheets: [
    {
      rows: {
        place: [text(200), true],
        lines: [
          {
            rows: {
              item: [text(64), true],
              lot: [key(64)],
              counted: [countOf, true],
            },
          },
          true,
        ],
      },
    },
  ],
};

/** A field's place in the file, as purchases[0].lines[1].price. */
const placeOf = (where, key) => (where ? `${where}.${key}` : key);

/** What is wrong with a row's shape, each at its place in the file. */
function shapeWrong(value, fields, where, wrong) {
  const names = Object.keys(fields).join(", ");
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    wrong.push(`${where || "the file"}: not an object of ${names}`);
    return;
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(fields, key)) {
      wrong.push(`${placeOf(where, key)}: not a field here, of ${names}`);
    }
  }
  for (const [key, [check, needed]] of Object.entries(fields)) {
    const at = placeOf(where, key);
    const field = value[key];
    if (field === undefined) {
      if (needed) wrong.push(`${at}: missing`);
    } else if (check.rows) {
      if (!Array.isArray(field) || (needed && field.length === 0)) {
        wrong.push(`${at}: not a list${needed ? " of one row or more" : ""}`);
      } else {
        field.forEach((row, n) =>
          shapeWrong(row, check.rows, `${at}[${n}]`, wrong),
        );
      }
    } else if (check.fields) {
      shapeWrong(field, check.fields, at, wrong);
    } else {
      const problem = check(field);
      if (problem) wrong.push(`${at}: ${problem}`);
    }
  }
}

/** A place's path in the set, its code after its parent's: MAIN/A-01. */
const pathOf = (place) => (place.in ? `${place.in}/${place.code}` : place.code);

/** The set's lists, an empty one for each the file leaves out. */
const setOf = (data) => ({
  currency: data.currency,
  registeredAddress: data.registeredAddress,
  taxNumber: data.taxNumber,
  taxCodes: data.taxCodes ?? [],
  places: data.places ?? [],
  items: data.items ?? [],
  partners: data.partners ?? [],
  openingStock: data.openingStock ?? [],
  reorderPoints: data.reorderPoints ?? [],
  purchases: data.purchases ?? [],
  sales: data.sales ?? [],
  invoices: data.invoices ?? [],
  licences: data.licences ?? [],
  recipes: data.recipes ?? [],
  runs: data.runs ?? [],
  customerReturns: data.customerReturns ?? [],
  supplierReturns: data.supplierReturns ?? [],
  loans: data.loans ?? [],
  borrowed: data.borrowed ?? [],
  consignments: data.consignments ?? [],
  countSheets: data.countSheets ?? [],
});

/** An address in a line of the run's output: its first line and its city. */
const addressLine = (address) =>
  [address.line1, address.city].filter(Boolean).join(", ");

/**
 * Everything wrong with the set, each at its place in the file, read
 * before the first request: its shape, then what its rows say together.
 */
export function setWrong(data) {
  const wrong = [];
  shapeWrong(data, SET_SHAPE, "", wrong);
  if (wrong.length > 0) return wrong;
  const set = setOf(data);

  const twice = (list, where, what, key) => {
    const seen = new Set();
    list.forEach((row, n) => {
      if (seen.has(key(row))) {
        wrong.push(`${where}[${n}]: ${what} ${key(row)} a second time`);
      }
      seen.add(key(row));
    });
  };
  twice(set.places, "places", "the place", pathOf);
  twice(set.items, "items", "the item", (item) => item.code);
  twice(set.partners, "partners", "the partner", (partner) => partner.code);
  twice(set.reorderPoints, "reorderPoints", "the item", (row) => row.item);
  twice(set.openingStock, "openingStock", "the item, place and lot", (row) =>
    `${row.item} ${row.place} ${row.lot ?? ""}`.trim(),
  );
  twice(
    [...set.purchases, ...set.sales],
    "orders",
    "the reference",
    (order) => order.reference,
  );
  twice(set.taxCodes, "taxCodes", "the tax code", (code) => code.name);
  set.taxCodes.forEach((code, n) =>
    twice(
      code.taxes ?? [],
      `taxCodes[${n}].taxes`,
      "the tax",
      (tax) => tax.name,
    ),
  );

  // An invoice bills a closed sale's shipment; one issued has a tax code on every line.
  twice(set.invoices, "invoices", "the sale", (invoice) => invoice.sale);
  const shipped = new Set(
    set.sales
      .filter((sale) => sale.status === "closed")
      .map((sale) => sale.reference),
  );
  set.invoices.forEach((invoice, n) => {
    if (!shipped.has(invoice.sale)) {
      wrong.push(
        `invoices[${n}].sale: ${invoice.sale} is not a closed sale of the file, so it has no shipment to invoice`,
      );
    }
    if (invoice.status === "issued" && invoice.taxCode === undefined) {
      wrong.push(
        `invoices[${n}].taxCode: missing, since an issued invoice has a tax code on every line`,
      );
    }
  });

  // A licence by its number, a recipe by the item it makes, each once; a
  // recipe's line never the item it makes.
  twice(set.licences, "licences", "the licence", (licence) => licence.number);
  twice(set.recipes, "recipes", "the item", (recipe) => recipe.item);
  set.recipes.forEach((recipe, n) => {
    twice(recipe.lines, `recipes[${n}].lines`, "the item", (line) => line.item);
    recipe.lines.forEach((line, l) => {
      if (line.item === recipe.item) {
        wrong.push(
          `recipes[${n}].lines[${l}].item: ${line.item} is the item the recipe makes`,
        );
      }
    });
  });

  // A lot where the file's item tracks lots, and none where it does not.
  const tracks = new Map(set.items.map((item) => [item.code, !!item.lots]));
  const lotWrong = (item, row, where) => {
    if (row.expiresInDays !== undefined && row.lot === undefined) {
      wrong.push(`${where}.expiresInDays: only with a lot`);
    }
    if (!tracks.has(item)) return;
    if (tracks.get(item) && row.lot === undefined) {
      wrong.push(`${where}.lot: missing, since ${item} tracks lots`);
    }
    if (!tracks.get(item) && row.lot !== undefined) {
      wrong.push(`${where}.lot: ${item} tracks no lots`);
    }
  };
  set.openingStock.forEach((row, n) =>
    lotWrong(row.item, row, `openingStock[${n}]`),
  );

  // A run by its reference, of an item a recipe of the file makes, each
  // override a line of that recipe; made and picked from places with
  // nothing inside them (ADR-024); one closed puts its output into a lot
  // where its item tracks lots.
  twice(set.runs, "runs", "the reference", (run) => run.reference);
  const recipes = new Map(set.recipes.map((recipe) => [recipe.item, recipe]));
  const holdPlaces = new Set(set.places.map((place) => place.in));
  set.runs.forEach((run, n) => {
    const where = `runs[${n}]`;
    const recipe = recipes.get(run.item);
    const overrides = run.overrides ?? [];
    if (!recipe) {
      wrong.push(
        `${where}.item: no recipe of the file makes ${run.item}, so a run of it has nothing to issue`,
      );
    }
    twice(overrides, `${where}.overrides`, "the item", (line) => line.item);
    overrides.forEach((line, l) => {
      if (recipe && !recipe.lines.some((each) => each.item === line.item)) {
        wrong.push(
          `${where}.overrides[${l}].item: ${line.item} is not a line of ${run.item}'s recipe`,
        );
      }
    });
    for (const [at, path] of [
      [`${where}.at`, run.at],
      [`${where}.from`, run.from],
      ...overrides.map((line, l) => [
        `${where}.overrides[${l}].from`,
        line.from,
      ]),
    ]) {
      if (holdPlaces.has(path)) {
        wrong.push(
          `${at}: ${path} has places inside it, and stock sits only at a place with nothing inside it`,
        );
      }
    }
    if (run.status !== "closed") {
      if (run.lot !== undefined) {
        wrong.push(
          `${where}.lot: only for a closed run, whose output it holds`,
        );
      }
    } else {
      lotWrong(run.item, run, where);
    }
  });

  // A customer's return by its sale, a closed one of the file, received
  // at a place with nothing inside it; a return to a supplier by its
  // number, on a closed purchase of the file; each line one of the
  // order's (W8, W9).
  const ordered = (orders) =>
    new Map(
      orders
        .filter((order) => order.status === "closed")
        .map((order) => [order.reference, order]),
    );
  const closedSales = ordered(set.sales);
  const closedPurchases = ordered(set.purchases);
  for (const [kind, list, key, orders, what] of [
    ["customerReturns", set.customerReturns, "sale", closedSales, "sale"],
    [
      "supplierReturns",
      set.supplierReturns,
      "purchase",
      closedPurchases,
      "purchase",
    ],
  ]) {
    list.forEach((row, n) => {
      const where = `${kind}[${n}]`;
      const order = orders.get(row[key]);
      if (!order) {
        wrong.push(
          `${where}.${key}: ${row[key]} is not a closed ${what} of the file, so nothing of it can go back`,
        );
      }
      twice(row.lines, `${where}.lines`, "the item", (line) => line.item);
      row.lines.forEach((line, l) => {
        if (order && !order.lines.some((each) => each.item === line.item)) {
          wrong.push(
            `${where}.lines[${l}].item: ${line.item} is not a line of ${row[key]}`,
          );
        }
      });
    });
  }
  twice(set.customerReturns, "customerReturns", "the sale", (row) => row.sale);
  twice(set.supplierReturns, "supplierReturns", "the number", (r) => r.number);
  set.customerReturns.forEach((row, n) => {
    if (holdPlaces.has(row.to)) {
      wrong.push(
        `customerReturns[${n}].to: ${row.to} has places inside it, and stock sits only at a place with nothing inside it`,
      );
    }
  });

  // A loan, a consignment and goods borrowed, each by the reference it
  // carries, once in its own list, since each is found again by its kind;
  // a consignment's report by its number, of its own lines; a borrowed
  // line an item or words, not both (W10 to W12).
  twice(set.borrowed, "borrowed", "the reference", (row) => row.reference);
  for (const [kind, list] of [
    ["loans", set.loans],
    ["consignments", set.consignments],
  ]) {
    twice(list, kind, "the reference", (row) => row.reference);
    list.forEach((row, n) =>
      twice(row.lines, `${kind}[${n}].lines`, "the item", (line) => line.item),
    );
  }
  set.consignments.forEach((row, n) => {
    const where = `consignments[${n}]`;
    twice(row.reports ?? [], `${where}.reports`, "the number", (r) => r.number);
    (row.reports ?? []).forEach((report, r) => {
      twice(
        report.lines,
        `${where}.reports[${r}].lines`,
        "the item",
        (line) => line.item,
      );
      report.lines.forEach((line, l) => {
        if (!row.lines.some((each) => each.item === line.item)) {
          wrong.push(
            `${where}.reports[${r}].lines[${l}].item: ${line.item} is not a line of ${row.reference}`,
          );
        }
      });
    });
  });
  set.borrowed.forEach((row, n) =>
    row.lines.forEach((line, l) => {
      if ((line.item === undefined) === (line.description === undefined)) {
        wrong.push(
          `borrowed[${n}].lines[${l}]: an item or a description, one of the two`,
        );
      }
    }),
  );

  // A count sheet by its place, each once, a place with nothing inside it,
  // so an item and its lot name one line of it (ADR-101).
  twice(set.countSheets, "countSheets", "the place", (row) => row.place);
  set.countSheets.forEach((row, n) => {
    const where = `countSheets[${n}]`;
    if (holdPlaces.has(row.place)) {
      wrong.push(
        `${where}.place: ${row.place} has places inside it, and a sheet of the set is for one with nothing inside it`,
      );
    }
    twice(row.lines, `${where}.lines`, "the item and lot", (line) =>
      `${line.item} ${line.lot ?? ""}`.trim(),
    );
    row.lines.forEach((line, l) =>
      lotWrong(line.item, line, `${where}.lines[${l}]`),
    );
  });

  for (const [kind, orders] of [
    ["purchases", set.purchases],
    ["sales", set.sales],
  ]) {
    orders.forEach((order, n) => {
      const where = `${kind}[${n}]`;
      const closed = order.status === "closed";
      twice(order.lines, `${where}.lines`, "the item", (line) => line.item);
      if (kind === "sales" && closed && order.from === undefined) {
        wrong.push(
          `${where}.from: missing, the place a closed sale ships from`,
        );
      }
      if (kind === "sales" && !closed && order.from !== undefined) {
        wrong.push(`${where}.from: only for a closed sale`);
      }
      order.lines.forEach((line, l) => {
        const at = `${where}.lines[${l}]`;
        if (kind !== "purchases") return;
        if (!closed) {
          if (line.receive !== undefined) {
            wrong.push(`${at}.receive: only for a closed purchase`);
          }
          return;
        }
        if (line.receive === undefined) {
          wrong.push(`${at}.receive: missing, what a closed purchase receives`);
          return;
        }
        twice(
          line.receive,
          `${at}.receive`,
          "the lot and place",
          (row) => `${row.lot ?? "no lot"} at ${row.place}`,
        );
        line.receive.forEach((row, r) =>
          lotWrong(line.item, row, `${at}.receive[${r}]`),
        );
        const total = line.receive.reduce(
          (sum, row) => sum + units(row.quantity),
          0n,
        );
        if (total !== units(line.quantity)) {
          wrong.push(
            `${at}.receive: its quantities make ${decimal(total)}, not the line's ${line.quantity}`,
          );
        }
      });
    });
  }
  return wrong;
}

/** Each place the organization holds with a code, by its path. */
function heldPaths(places) {
  const byId = new Map(places.map((place) => [place.id, place]));
  const pathTo = (place) => {
    const parent = place.parentId && byId.get(place.parentId);
    return parent ? `${pathTo(parent)}/${place.code}` : place.code;
  };
  return new Map(
    places.filter((place) => place.code).map((place) => [pathTo(place), place]),
  );
}

/**
 * The set's writes (the header's order), each passed over where it
 * exists. A dry run's make answers null, so what is inside a row it
 * would make is listed as made too, never read.
 */
async function loadSet({ data, me, today, dryRun, read, make, passOver }) {
  const set = setOf(data);
  const orders = [
    ...set.purchases.map((order) => ["purchase", order]),
    ...set.sales.map((order) => ["sale", order]),
  ];
  const lists = [
    set.taxCodes,
    set.places,
    set.items,
    set.partners,
    set.openingStock,
    set.reorderPoints,
    set.licences,
    set.recipes,
    set.runs,
    set.customerReturns,
    set.supplierReturns,
    set.loans,
    set.borrowed,
    set.consignments,
    set.countSheets,
  ];
  const papers = set.currency || set.registeredAddress || set.taxNumber;
  if (!papers && orders.length === 0 && lists.every((l) => !l.length)) {
    return;
  }
  const soon = Math.max(1, Math.floor(me.expiryWarningDays / 2));
  const costed = set.openingStock.some((row) => row.cost !== undefined);
  // A store's report of what it sold is a sale, priced in the base currency.
  const reported = set.consignments.some((row) => row.reports?.length);

  // What the organization holds, read before any write.
  const organization =
    papers || orders.length > 0 || costed || reported
      ? (await read("/v1/organization")).organization
      : null;
  const heldTaxCodes = new Map(
    set.taxCodes.length > 0 || set.invoices.length > 0
      ? (await read("/v1/tax-codes")).taxCodes.map((code) => [code.name, code])
      : [],
  );
  const heldPlaces = heldPaths(await read("/v1/locations"));
  const heldItems = new Map(
    (await read("/v1/products/variants")).map((item) => [item.sku, item]),
  );
  const heldPartners = new Map(
    (await read("/v1/partners"))
      .filter((partner) => partner.code)
      .map((partner) => [partner.code, partner]),
  );
  const heldLicences = new Map(
    set.licences.length > 0 || set.recipes.some((recipe) => recipe.licence)
      ? (await read("/v1/product-licences")).map((held) => [held.number, held])
      : [],
  );

  // Every name the file uses is the file's or the organization's.
  const missing = [];
  const known = (names, held, kind) => (name, where) => {
    if (!names.has(name) && !held.has(name)) {
      missing.push(
        `${where}: ${kind} ${name} is neither in the file nor in the organization`,
      );
    }
  };
  const place = known(new Set(set.places.map(pathOf)), heldPlaces, "the place");
  const item = known(
    new Set(set.items.map((row) => row.code)),
    heldItems,
    "the item",
  );
  const partner = known(
    new Set(set.partners.map((row) => row.code)),
    heldPartners,
    "the partner",
  );
  set.places.forEach((row, n) => row.in && place(row.in, `places[${n}].in`));
  set.openingStock.forEach((row, n) => {
    item(row.item, `openingStock[${n}].item`);
    place(row.place, `openingStock[${n}].place`);
  });
  set.reorderPoints.forEach((row, n) =>
    item(row.item, `reorderPoints[${n}].item`),
  );
  for (const [kind, list] of [
    ["purchases", set.purchases],
    ["sales", set.sales],
  ]) {
    list.forEach((order, n) => {
      const where = `${kind}[${n}]`;
      if (order.supplier) partner(order.supplier, `${where}.supplier`);
      if (order.customer) partner(order.customer, `${where}.customer`);
      if (order.from) place(order.from, `${where}.from`);
      order.lines.forEach((line, l) => {
        item(line.item, `${where}.lines[${l}].item`);
        (line.receive ?? []).forEach((row, r) =>
          place(row.place, `${where}.lines[${l}].receive[${r}].place`),
        );
      });
    });
  }
  const taxCode = known(
    new Set(set.taxCodes.map((row) => row.name)),
    heldTaxCodes,
    "the tax code",
  );
  set.invoices.forEach(
    (row, n) => row.taxCode && taxCode(row.taxCode, `invoices[${n}].taxCode`),
  );
  const licence = known(
    new Set(set.licences.map((row) => row.number)),
    heldLicences,
    "the licence",
  );
  set.recipes.forEach((row, n) => {
    item(row.item, `recipes[${n}].item`);
    if (row.licence) licence(row.licence, `recipes[${n}].licence`);
    row.lines.forEach((line, l) =>
      item(line.item, `recipes[${n}].lines[${l}].item`),
    );
  });
  // A run's item and its overrides' are its recipe's, named above.
  set.runs.forEach((row, n) => {
    place(row.at, `runs[${n}].at`);
    place(row.from, `runs[${n}].from`);
    (row.overrides ?? []).forEach((line, l) =>
      place(line.from, `runs[${n}].overrides[${l}].from`),
    );
  });
  // A return's lines are its order's, named above.
  set.customerReturns.forEach((row, n) =>
    place(row.to, `customerReturns[${n}].to`),
  );
  for (const [kind, list] of [
    ["loans", set.loans],
    ["consignments", set.consignments],
  ]) {
    list.forEach((row, n) => {
      partner(row.partner, `${kind}[${n}].partner`);
      place(row.from, `${kind}[${n}].from`);
      row.lines.forEach((line, l) =>
        item(line.item, `${kind}[${n}].lines[${l}].item`),
      );
    });
  }
  set.borrowed.forEach((row, n) => {
    partner(row.partner, `borrowed[${n}].partner`);
    row.lines.forEach((line, l) => {
      if (line.item) item(line.item, `borrowed[${n}].lines[${l}].item`);
      place(line.place, `borrowed[${n}].lines[${l}].place`);
    });
  });
  set.countSheets.forEach((row, n) => {
    place(row.place, `countSheets[${n}].place`);
    row.lines.forEach((line, l) =>
      item(line.item, `countSheets[${n}].lines[${l}].item`),
    );
  });
  const currency = organization?.baseCurrency ?? set.currency;
  if ((orders.length > 0 || costed || reported) && !currency) {
    missing.push(
      "currency: missing, and the organization has no base currency for the orders' prices, the opening stock's costs and the stores' reports",
    );
  }
  if (missing.length > 0) {
    throw new Stop(`${missing.join("; ")}. Nothing was written.`);
  }

  /** A lot as Receive takes it, its expiry a day from the run's. */
  const lotOf = (row) => ({
    code: row.lot,
    ...(row.expiresInDays === undefined
      ? { expiry: "none" }
      : {
          expiry: "date",
          expiresAt: daysAfter(
            today,
            row.expiresInDays === "soon" ? soon : row.expiresInDays,
          ),
        }),
  });

  /** Every entry of a list read page by page, its cursor sent as before, or as the list names it. */
  async function everyEntry(pattern, params, query = {}, cursor = "before") {
    const entries = [];
    let before = null;
    do {
      const page = await read(pattern, {
        params,
        query: {
          ...query,
          limit: "100",
          ...(before ? { [cursor]: before } : {}),
        },
      });
      entries.push(...page.entries);
      before = page.nextCursor;
    } while (before);
    return entries;
  }

  /**
   * A state change's again: the record its look-up finds, read after the
   * wait, has moved past the status the change starts from. A look-up that
   * finds nothing is never taken as done, so the change is sent again.
   */
  const movedFrom = (lookUp, from) => async () => {
    const found = await lookUp();
    return found && found.status !== from ? { found: {} } : {};
  };

  /**
   * The id of the holder's line of the file's item, an order's or a lent
   * record's; undefined where a dry run would make the holder. A holder
   * without the item stops the run before anything is sent: what it is,
   * then why it cannot be done as the file plans and what to do.
   */
  function lineOf(holder, code, what, cannot) {
    if (!holder) return undefined;
    const line = holder.lines.find(
      (each) => each.variantId === items.get(code),
    );
    if (!line) {
      throw new Stop(
        `${what} has no line for ${code}, so it cannot be ${cannot}`,
      );
    }
    return line.id;
  }

  // The base currency, only where none is set yet.
  if (set.currency) {
    if (organization.baseCurrency) {
      passOver("base currency", organization.baseCurrency);
    } else {
      await make("base currency", set.currency, "PATCH", "/v1/organization", {
        body: { baseCurrency: set.currency },
        again: async () => {
          const held = (await read("/v1/organization")).organization;
          return held.baseCurrency ? { found: { organization: held } } : {};
        },
      });
    }
  }

  // The organization's papers, each only where none is set (W2): its own are kept.
  /** The organization read again, as a second run reads it. */
  const heldOrganization = async () =>
    (await read("/v1/organization")).organization;
  if (set.registeredAddress) {
    if (organization.address) {
      passOver("registered address", addressLine(organization.address));
    } else {
      await make(
        "registered address",
        addressLine(set.registeredAddress),
        "PUT",
        "/v1/organization/address",
        {
          body: set.registeredAddress,
          again: async () =>
            (await heldOrganization()).address ? { found: {} } : {},
        },
      );
    }
  }
  if (set.taxNumber) {
    if (organization.taxRegistrationNumber) {
      passOver("tax number", organization.taxRegistrationNumber);
    } else {
      await make("tax number", set.taxNumber, "PATCH", "/v1/organization", {
        body: { taxRegistrationNumber: set.taxNumber },
        again: async () =>
          (await heldOrganization()).taxRegistrationNumber ? { found: {} } : {},
      });
    }
  }

  // The tax codes, by their name; null for one a dry run would make.
  const taxCodes = new Map(
    [...heldTaxCodes].map(([name, held]) => [name, held.id]),
  );
  for (const row of set.taxCodes) {
    if (heldTaxCodes.has(row.name)) {
      passOver("tax code", row.name);
      continue;
    }
    const made = await make("tax code", row.name, "POST", "/v1/tax-codes", {
      body: { name: row.name, components: row.taxes ?? [] },
      again: async () => {
        const held = (await read("/v1/tax-codes")).taxCodes.find(
          (code) => code.name === row.name,
        );
        return held ? { found: { taxCode: held } } : {};
      },
      keyed: "tax_codes_org_name_key",
    });
    taxCodes.set(row.name, made?.taxCode.id ?? null);
  }

  // The places, a parent before what is inside it; null for one a dry run would make.
  const places = new Map(
    [...heldPlaces].map(([path, place]) => [path, place.id]),
  );
  const depth = (row) => pathOf(row).split("/").length;
  /** The place at a path, read again, as heldPlaces was. */
  const placeAt = async (path) =>
    heldPaths(await read("/v1/locations")).get(path);
  for (const row of [...set.places].sort((a, b) => depth(a) - depth(b))) {
    const path = pathOf(row);
    const found = heldPlaces.get(path);
    if (found) {
      passOver("place", path);
    } else {
      const made = await make("place", path, "POST", "/v1/locations", {
        body: {
          type: row.type,
          name: row.name,
          code: row.code,
          ...(row.in ? { parentId: places.get(row.in) } : {}),
        },
        again: async () => {
          const held = await placeAt(path);
          return held ? { found: { location: held } } : {};
        },
        keyed: row.in
          ? "locations_org_parent_code_key"
          : "locations_org_root_code_key",
      });
      places.set(path, made?.location.id ?? null);
    }
    if (row.available === false && (!found || found.isAvailable)) {
      await make("place not for picking", path, "PATCH", "/v1/locations/{id}", {
        params: { id: places.get(path) },
        body: { isAvailable: false },
        again: async () => {
          const held = await placeAt(path);
          return held?.isAvailable === false
            ? { found: { location: held } }
            : {};
        },
      });
    }
  }

  // The items, by their code.
  const items = new Map([...heldItems].map(([code, held]) => [code, held.id]));
  for (const row of set.items) {
    if (heldItems.has(row.code)) {
      passOver("item", `${row.code}, ${row.name}`);
      continue;
    }
    const made = await make(
      "item",
      `${row.code}, ${row.name}`,
      "POST",
      "/v1/products",
      {
        body: {
          type: row.type,
          name: row.name,
          variant: {
            sku: row.code,
            ...(row.unit ? { unitOfMeasure: row.unit } : {}),
            tracksLots: !!row.lots,
          },
        },
        again: async () => {
          const variants = await read("/v1/products/variants");
          const held = variants.find((variant) => variant.sku === row.code);
          return held ? { found: { product: { variants: [held] } } } : {};
        },
        keyed: "product_variants_org_sku_key",
      },
    );
    items.set(row.code, made?.product.variants[0].id ?? null);
  }

  // The partners, by their code.
  const partners = new Map(
    [...heldPartners].map(([code, held]) => [code, held.id]),
  );
  for (const row of set.partners) {
    if (heldPartners.has(row.code)) {
      passOver("partner", `${row.code}, ${row.name}`);
      continue;
    }
    const made = await make(
      "partner",
      `${row.code}, ${row.name}`,
      "POST",
      "/v1/partners",
      {
        body: {
          name: row.name,
          code: row.code,
          isCustomer: !!row.customer,
          isSupplier: !!row.supplier,
        },
        again: async () => {
          const held = (await read("/v1/partners")).find(
            (partner) => partner.code === row.code,
          );
          return held ? { found: { partner: held } } : {};
        },
        keyed: "partners_org_code_key",
      },
    );
    partners.set(row.code, made?.partner.id ?? null);
  }

  // A billing address on each partner the file gives one, where it has no
  // active billing address, the one an invoice is issued to (W2).
  for (const row of set.partners) {
    if (!row.billingAddress) continue;
    const partnerId = partners.get(row.code);
    const hasOne = async () =>
      (
        await read("/v1/partners/{partnerId}/addresses", {
          params: { partnerId },
        })
      ).some((address) => address.isActive && address.isBilling);
    if (partnerId && (await hasOne())) {
      passOver("billing address", row.code);
      continue;
    }
    await make(
      "billing address",
      `${row.code}, ${addressLine(row.billingAddress)}`,
      "POST",
      "/v1/partners/{partnerId}/addresses",
      {
        params: { partnerId },
        body: { ...row.billingAddress, isBilling: true },
        again: async () => ((await hasOne()) ? { found: {} } : {}),
      },
    );
  }

  /**
   * What an opening stock's row received that still waits for a cost: a
   * receipt of Opening stock, of its item, lot and quantity; or undefined.
   */
  const waitingCost = async (row) =>
    (await everyEntry("/v1/costs/needs-cost", {})).find(
      (entry) =>
        entry.variantId === items.get(row.item) &&
        entry.reason === "receipt" &&
        entry.reasonDetail === "opening" &&
        (entry.lotCode ?? undefined) === row.lot &&
        units(entry.quantity) === units(row.quantity) &&
        entry.takesCost,
    );

  // The opening stock, as Receive stock with no order, Opening stock its reason; then its cost (W4).
  for (const row of set.openingStock) {
    const variantId = items.get(row.item);
    const placeId = places.get(row.place);
    const label = `${row.item}${row.lot ? ` lot ${row.lot}` : ""}, ${row.quantity} at ${row.place}`;
    const holds = async () =>
      (
        await read("/v1/stock/by-code/{variantId}/places", {
          params: { variantId },
          query: { locationId: placeId },
        })
      ).places.some(
        (held) => held.locationId === placeId && positive(held.onHand),
      );
    const received = !(variantId && placeId && (await holds()));
    if (received) {
      await make("opening stock", label, "POST", "/v1/stock/movements", {
        body: {
          reason: "receipt",
          reasonDetail: "opening",
          variantId,
          toLocationId: placeId,
          quantity: row.quantity,
          ...(row.lot ? { lot: lotOf(row) } : {}),
        },
        again: async () => ((await holds()) ? { found: {} } : {}),
      });
    } else {
      passOver("opening stock", label);
    }
    if (row.cost === undefined) continue;

    // What a dry run would receive waits, unread; anything else is read.
    const waiting = dryRun && received ? {} : await waitingCost(row);
    if (!waiting) {
      passOver("cost", label);
      continue;
    }
    await make(
      "cost",
      `${label}, ${row.cost} ${currency} a unit`,
      "PUT",
      "/v1/costs/valuations/{id}",
      {
        params: { id: waiting.id },
        body: { unitPrice: row.cost, currency },
        again: async () => ((await waitingCost(row)) ? {} : { found: {} }),
      },
    );
  }

  // The reorder points, bought, just enough.
  for (const row of set.reorderPoints) {
    const variantId = items.get(row.item);
    const isSet = async () =>
      (
        await everyEntry("/v1/stock/reorder-points", {}, { search: row.item })
      ).some((point) => point.variantId === variantId);
    if (variantId && (await isSet())) {
      passOver("reorder point", row.item);
      continue;
    }
    await make(
      "reorder point",
      `${row.item} at ${row.point}`,
      "POST",
      "/v1/stock/reorder-points/{variantId}",
      {
        params: { variantId },
        body: {
          source: "bought",
          reorderPoint: row.point,
          rule: "just_enough",
        },
        again: async () => ((await isSet()) ? { found: {} } : {}),
        keyed: "reorder_points_org_variant_key",
      },
    );
  }

  /** The order holding the reference, the latest not cancelled first, in full; or null. */
  async function orderOf(direction, reference) {
    const same = (
      await everyEntry(
        "/v1/orders",
        {},
        { status: "all", direction, search: reference },
      )
    ).filter((order) => order.reference === reference);
    const found = same.find((order) => order.status !== "cancelled") ?? same[0];
    return found ? read("/v1/orders/{id}", { params: { id: found.id } }) : null;
  }

  /** What a purchase's receipts brought of an item's planned lot to its place. */
  const brought = (receipts, code, planned, placeId) =>
    receipts
      .filter(
        (receipt) =>
          receipt.currentSku === code &&
          (receipt.lotCode ?? undefined) === planned.lot &&
          receipt.toLocationId === placeId,
      )
      .reduce((sum, receipt) => sum + units(receipt.received), 0n);

  /** A confirmed purchase's receipts, what each planned lot still lacks; whether any. */
  async function receive(row, order) {
    const receipts = () =>
      order ? everyEntry("/v1/orders/{id}/receipts", { id: order.id }) : [];
    let held = await receipts();
    let any = false;
    for (const line of row.lines) {
      const lineId = lineOf(
        order,
        line.item,
        row.reference,
        "received as the file plans: give it the line in the app, or take the order out of the file.",
      );
      for (const planned of line.receive) {
        const placeId = places.get(planned.place);
        const label = `${row.reference} ${line.item}${planned.lot ? ` lot ${planned.lot}` : ""}`;
        const lack =
          units(planned.quantity) - brought(held, line.item, planned, placeId);
        if (lack <= 0n) {
          passOver("receipt", `${label} at ${planned.place}`);
          continue;
        }
        any = true;
        const receipt = (quantity) => ({
          toLocationId: placeId,
          quantity: decimal(quantity),
          ...(planned.lot ? { lot: lotOf(planned) } : {}),
        });
        await make(
          "receipt",
          `${label}, ${decimal(lack)} at ${planned.place}`,
          "POST",
          "/v1/orders/{id}/lines/{lineId}/receipts",
          {
            params: { id: order?.id, lineId },
            body: receipt(lack),
            again: async () => {
              held = await receipts();
              const still =
                units(planned.quantity) -
                brought(held, line.item, planned, placeId);
              return still <= 0n ? { found: {} } : { body: receipt(still) };
            },
          },
        );
      }
    }
    return any;
  }

  /** A confirmed sale shipped by its latest pick list where nothing has shipped; whether it was. */
  async function ship(row, order) {
    const from = places.get(row.from);
    const label = `${row.reference} from ${row.from}`;
    const shipped = (found) =>
      found?.lines.some((line) => positive(line.quantityFulfilled));
    const picked = (found) => found?.pickList?.locationId === from;
    if (shipped(order)) {
      passOver("shipment", label);
      return false;
    }
    if (picked(order)) {
      passOver("pick list", label);
    } else {
      await make("pick list", label, "POST", "/v1/orders/{id}/pick-lists", {
        params: { id: order?.id },
        body: { fromLocationId: from },
        again: async () =>
          picked(await orderOf("sale", row.reference)) ? { found: {} } : {},
      });
    }
    const shipment = (found) => ({
      fromLocationId: from,
      lines: (found?.lines ?? [])
        .filter((line) => positive(line.quantityOutstanding))
        .map((line) => ({
          lineId: line.id,
          quantity: line.quantityOutstanding,
        })),
      pickedBy: me.name,
    });
    await make("shipment", label, "POST", "/v1/orders/{id}/shipments", {
      params: { id: order?.id },
      body: shipment(order),
      again: async () => {
        const found = await orderOf("sale", row.reference);
        return shipped(found) ? { found: {} } : { body: shipment(found) };
      },
    });
    return true;
  }

  // The purchases, then the sales, each by its reference, on from its status.
  for (const [direction, row] of orders) {
    const ref = row.reference;
    let order = await orderOf(direction, ref);
    if (order) {
      passOver(direction, `${ref} (${order.status})`);
    } else {
      const made = await make(direction, ref, "POST", "/v1/orders", {
        body: {
          partnerId: partners.get(row.supplier ?? row.customer),
          direction,
          reference: ref,
          ...(row.expectedInDays === undefined
            ? {}
            : { expectedAt: daysAfter(today, row.expectedInDays) }),
          lines: row.lines.map((line) => ({
            variantId: items.get(line.item),
            quantityOrdered: line.quantity,
            unitPrice: line.price,
            currency,
          })),
        },
        again: async () => {
          const found = await orderOf(direction, ref);
          return found ? { found: { order: found } } : {};
        },
      });
      order = made?.order ?? null;
    }
    const thisOrder = () => orderOf(direction, ref);
    if (row.status === "draft") continue;
    if (order?.status === "fulfilled" || order?.status === "cancelled")
      continue;
    if (!order || order.status === "draft") {
      await make("confirmation", ref, "PATCH", "/v1/orders/{id}", {
        params: { id: order?.id },
        body: { status: "confirmed" },
        again: movedFrom(thisOrder, "draft"),
      });
    }
    if (row.status === "confirmed") continue;

    const moved =
      direction === "purchase"
        ? await receive(row, order)
        : await ship(row, order);
    const inFull = dryRun
      ? !order || order.fullyFulfilled || moved
      : (await read("/v1/orders/{id}", { params: { id: order.id } }))
          .fullyFulfilled;
    if (inFull) {
      await make("close", ref, "PATCH", "/v1/orders/{id}", {
        params: { id: order?.id },
        body: { status: "fulfilled" },
        again: movedFrom(thisOrder, "confirmed"),
      });
    }
  }

  /** The invoice standing on a shipment, a draft or issued; or undefined. */
  const invoiceOn = async (orderId, shipmentId) =>
    (await everyEntry("/v1/invoices", {}, { orderId })).find(
      (invoice) =>
        invoice.shipmentId === shipmentId && invoice.status !== "voided",
    );

  // The invoices, each of its sale's first shipment that stands, on from its status (W3).
  for (const row of set.invoices) {
    const order = await orderOf("sale", row.sale);
    const shipment = order
      ? (await read("/v1/orders/{id}/shipments", { params: { id: order.id } }))
          .filter((held) => !held.voidedAt)
          .at(-1)
      : undefined;
    if (!shipment && !dryRun) {
      throw new Stop(
        `${row.sale} has no shipment that stands, so there is nothing to invoice: ship it in the app, or take its invoice out of the file.`,
      );
    }
    let invoice = shipment && (await invoiceOn(order.id, shipment.id));
    if (invoice) {
      passOver("invoice", `${row.sale} (${invoice.status})`);
    } else {
      const made = await make("invoice", row.sale, "POST", "/v1/invoices", {
        body: {
          shipmentId: shipment?.id,
          ...(row.taxCode ? { taxCodeId: taxCodes.get(row.taxCode) } : {}),
        },
        again: async () => {
          const found = await invoiceOn(order.id, shipment.id);
          return found ? { found: { invoice: found } } : {};
        },
        keyed: "invoices_shipment_standing_key",
      });
      invoice = made?.invoice;
    }
    if (row.status === "issued" && invoice?.status !== "issued") {
      await make(
        "issue",
        `${row.sale}'s invoice on ${today}`,
        "POST",
        "/v1/invoices/{id}/issue",
        {
          params: { id: invoice?.id },
          body: { invoiceDate: today },
          again: movedFrom(() => invoiceOn(order.id, shipment.id), "draft"),
        },
      );
    }
  }

  // The licences, by their number (W7); null for one a dry run would make.
  const licences = new Map(
    [...heldLicences].map(([number, held]) => [number, held.id]),
  );
  /** The licence of a number, read again, as heldLicences was. */
  const licenceOf = async (number) =>
    (await read("/v1/product-licences")).find((held) => held.number === number);
  for (const row of set.licences) {
    if (heldLicences.has(row.number)) {
      passOver("licence", row.number);
      continue;
    }
    const expiresAt =
      row.expiresInDays === undefined
        ? undefined
        : daysAfter(today, row.expiresInDays);
    const made = await make(
      "licence",
      `${row.number}, ${row.authority}${expiresAt ? `, expiring ${expiresAt}` : ""}`,
      "POST",
      "/v1/product-licences",
      {
        body: {
          number: row.number,
          authority: row.authority,
          ...(expiresAt ? { expiresAt } : {}),
        },
        again: async () => {
          const held = await licenceOf(row.number);
          return held ? { found: { licence: held } } : {};
        },
        keyed: "product_licences_org_authority_number_key",
      },
    );
    licences.set(row.number, made?.licence.id ?? null);
  }

  // The recipes, each by the item it makes, promoted (W5, W6): the one in
  // use is passed over, a draft found goes on to its promotion. Each one's
  // id by its item, for the runs; null for one a dry run would make.
  const recipes = new Map();
  for (const row of set.recipes) {
    const outputVariantId = items.get(row.item);
    /** The item's recipe in use, or else its newest draft; or undefined. */
    const recipeOf = async () => {
      const held = await read("/v1/boms", { query: { outputVariantId } });
      return (
        held.find((recipe) => recipe.status === "active") ??
        held.find((recipe) => recipe.status === "draft")
      );
    };
    let recipe = outputVariantId ? await recipeOf() : undefined;
    if (recipe) {
      passOver("recipe", `${row.item} (${recipe.status})`);
    } else {
      const made = await make(
        "recipe",
        `${row.item}${row.licence ? `, under ${row.licence}` : ""}`,
        "POST",
        "/v1/boms",
        {
          body: {
            outputVariantId,
            outputQuantity: row.quantity,
            ...(row.licence ? { licenceId: licences.get(row.licence) } : {}),
            lines: row.lines.map((line) => ({
              componentVariantId: items.get(line.item),
              quantity: line.quantity,
            })),
          },
          again: async () => {
            const found = await recipeOf();
            return found ? { found: { bom: found } } : {};
          },
        },
      );
      recipe = made?.bom;
    }
    if (recipe?.status !== "active") {
      await make(
        "promotion",
        `${row.item}'s recipe`,
        "POST",
        "/v1/boms/{id}/promote",
        {
          params: { id: recipe?.id },
          again: movedFrom(recipeOf, "draft"),
        },
      );
    }
    recipes.set(row.item, recipe?.id ?? null);
  }

  /** The run holding the reference, the latest not cancelled first, in full; or null. */
  async function runOf(reference) {
    const same = (
      await everyEntry("/v1/production-orders", {}, { search: reference })
    ).filter((run) => run.reference === reference);
    const found = same.find((run) => run.status !== "cancelled") ?? same[0];
    return found
      ? read("/v1/production-orders/{id}", { params: { id: found.id } })
      : null;
  }

  // The runs, each by its reference, on from its status (W5, W6).
  for (const row of set.runs) {
    const ref = row.reference;
    let run = await runOf(ref);
    if (run) {
      passOver("run", `${ref} (${run.status})`);
    } else {
      const made = await make(
        "run",
        `${ref}, ${row.quantity} ${row.item} at ${row.at}`,
        "POST",
        "/v1/production-orders",
        {
          body: {
            outputVariantId: items.get(row.item),
            bomId: recipes.get(row.item),
            locationId: places.get(row.at),
            quantityPlanned: row.quantity,
            reference: ref,
          },
          again: async () => {
            const found = await runOf(ref);
            return found ? { found: { productionOrder: found } } : {};
          },
        },
      );
      run = made?.productionOrder ?? null;
    }
    if (run?.status === "completed" || run?.status === "cancelled") continue;
    const thisRun = () => runOf(ref);

    // Its components moved to where it is made, each from its place, the
    // lots as the server takes them (ADR-032, ADR-039).
    if (!run || run.status === "draft") {
      const overrides = row.overrides ?? [];
      await make(
        "release",
        [
          `${ref} from ${row.from}`,
          ...overrides.map((line) => `${line.item} from ${line.from}`),
        ].join(", "),
        "POST",
        "/v1/production-orders/{id}/release",
        {
          params: { id: run?.id },
          body: {
            sourceLocationId: places.get(row.from),
            ...(overrides.length > 0
              ? {
                  overrides: overrides.map((line) => ({
                    componentVariantId: items.get(line.item),
                    sourceLocationId: places.get(line.from),
                  })),
                }
              : {}),
          },
          again: movedFrom(thisRun, "draft"),
        },
      );
    }
    if (row.status === "released") continue;

    // What its output still lacks, into the file's lot, by the latest day
    // the server gives a new batch (ADR-032, amended); read again once
    // released, as only a released run has that day.
    const now =
      run && !dryRun && run.status !== "released"
        ? await read("/v1/production-orders/{id}", { params: { id: run.id } })
        : run;
    const lack = (found) =>
      units(found?.quantityPlanned ?? row.quantity) -
      units(found?.quantityProduced ?? "0");
    const output = (quantity, found) => ({
      quantity: decimal(quantity),
      ...(row.lot
        ? {
            lot: {
              code: row.lot,
              ...(found?.outputExpiry
                ? { expiresAt: found.outputExpiry.expiresBy }
                : {}),
            },
          }
        : {}),
    });
    if (lack(now) <= 0n) {
      passOver("output", ref);
    } else {
      const body = output(lack(now), now);
      await make(
        "output",
        `${ref}, ${body.quantity}${row.lot ? ` into lot ${row.lot}` : ""}${body.lot?.expiresAt ? `, expiring ${body.lot.expiresAt}` : ""}`,
        "POST",
        "/v1/production-orders/{id}/output",
        {
          params: { id: run?.id },
          body,
          again: async () => {
            const found = await runOf(ref);
            const still = lack(found);
            return still <= 0n ? { found: {} } : { body: output(still, found) };
          },
        },
      );
    }

    // Closed with what was planned as used.
    await make("run close", ref, "POST", "/v1/production-orders/{id}/close", {
      params: { id: run?.id },
      body: {},
      again: movedFrom(thisRun, "released"),
    });
  }

  /**
   * A tracked line's lots for a quantity, earliest expiry first, each
   * taking what it can: [{ lotId, expiresAt, can }] to [{ lotId, quantity }].
   */
  const earliestLots = (lots, quantity) => {
    let left = quantity;
    const taken = [];
    for (const lot of [...lots].sort((a, b) =>
      (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999"),
    )) {
      if (left <= 0n) break;
      const take = lot.can < left ? lot.can : left;
      if (take <= 0n) continue;
      taken.push({ lotId: lot.lotId, quantity: decimal(take) });
      left -= take;
    }
    return taken;
  };
  /** A list of the lines, as "2 FO-90, 6 MAG-120". */
  const linesLabel = (lines) =>
    lines.map((line) => `${line.quantity} ${line.item}`).join(", ");

  // The customers' returns, each by its sale and its reason (W8):
  // authorized, its goods received where the file says and joined to it,
  // left open.
  for (const row of set.customerReturns) {
    const order = await orderOf("sale", row.sale);
    /**
     * The sale's return authorization carrying the file's reason whole, the
     * latest not cancelled first, in full; or undefined. A return a person
     * raised on the sale, by any other reason, is never taken for it.
     */
    const rmaOf = async () => {
      const same = (
        order
          ? await everyEntry(
              "/v1/return-authorizations",
              {},
              { orderId: order.id },
            )
          : []
      ).filter((rma) => rma.reason === row.reason);
      const found = same.find((rma) => rma.status !== "cancelled") ?? same[0];
      return found
        ? (
            await read("/v1/return-authorizations/{id}", {
              params: { id: found.id },
            })
          ).returnAuthorization
        : undefined;
    };
    const saleLine = (code) =>
      lineOf(
        order,
        code,
        row.sale,
        "returned as the file plans: take the return out of the file.",
      );
    let rma = await rmaOf();
    if (rma) {
      passOver("customer return", `${row.sale} (${rma.status})`);
    } else {
      const made = await make(
        "customer return",
        `${row.sale}, ${linesLabel(row.lines)}`,
        "POST",
        "/v1/return-authorizations",
        {
          body: {
            orderId: order?.id,
            reason: row.reason,
            expectsGoods: true,
            lines: row.lines.map((line) => ({
              lineId: saleLine(line.item),
              quantity: line.quantity,
              resolution: line.resolution,
            })),
          },
          again: async () => {
            const found = await rmaOf();
            return found ? { found: { returnAuthorization: found } } : {};
          },
        },
      );
      rma = made?.returnAuthorization;
    }
    if (rma && rma.status !== "open") continue;

    // What is still to come of each line, by the sale's line; all of the
    // file's where a dry run would make the authorization.
    const toCome = (found) =>
      found
        ? found.lines
            .map((line) => [
              line.orderLineId,
              units(line.quantity) - units(line.quantityReceived),
            ])
            .filter(([, quantity]) => quantity > 0n)
        : row.lines.map((line) => [saleLine(line.item), units(line.quantity)]);
    /** The return's body: each tracked line by the lots that shipped, earliest expiry first. */
    const returned = async (found) => {
      const returnable = order
        ? await read("/v1/orders/{id}/returns/returnable", {
            params: { id: order.id },
          })
        : [];
      return {
        toLocationId: places.get(row.to),
        returnAuthorizationId: found?.id,
        lines: toCome(found).map(([lineId, quantity]) => {
          const held = returnable.find((line) => line.lineId === lineId);
          return held?.tracksLots
            ? {
                lineId,
                lots: earliestLots(
                  held.lots.map((lot) => ({
                    lotId: lot.lotId,
                    expiresAt: lot.expiresAt,
                    can: units(lot.shipped) - units(lot.returned),
                  })),
                  quantity,
                ),
              }
            : { lineId, quantity: decimal(quantity) };
        }),
      };
    };
    const label = `${row.sale} into ${row.to}`;
    if (toCome(rma).length === 0) {
      passOver("return received", label);
      continue;
    }
    await make("return received", label, "POST", "/v1/orders/{id}/returns", {
      params: { id: order?.id },
      body: dryRun ? {} : await returned(rma),
      again: async () => {
        const found = await rmaOf();
        return toCome(found).length === 0
          ? { found: {} }
          : { body: await returned(found) };
      },
    });
  }

  // The returns to suppliers, each by its number (W9): raised on the
  // purchase, then shipped back from where the goods are, as the server
  // proposes; no answer recorded.
  for (const row of set.supplierReturns) {
    /** The return carrying the number, the latest not cancelled first; or undefined. */
    const returnOf = async () => {
      const same = (
        await everyEntry(
          "/v1/supplier-returns",
          {},
          { search: row.number },
          "cursor",
        )
      ).filter((held) => held.supplierReturnNumber === row.number);
      return same.find((held) => held.status !== "cancelled") ?? same[0];
    };
    let held = await returnOf();
    if (held) {
      passOver("supplier return", `${row.number} (${held.status})`);
    } else {
      const order = await orderOf("purchase", row.purchase);
      const returnable = order
        ? (
            await read("/v1/supplier-returns/returnable/{orderId}", {
              params: { orderId: order.id },
            })
          ).purchase.lines
        : [];
      const made = await make(
        "supplier return",
        `${row.number} on ${row.purchase}, ${linesLabel(row.lines)}`,
        "POST",
        "/v1/supplier-returns",
        {
          body: {
            orderId: order?.id,
            supplierReturnNumber: row.number,
            lines: row.lines.map((line) => {
              const variantId = items.get(line.item);
              const lots = returnable.find(
                (each) => each.variantId === variantId,
              );
              return {
                variantId,
                ...(lots?.tracksLots
                  ? {
                      lots: earliestLots(
                        lots.lots.map((lot) => ({
                          lotId: lot.lotId,
                          expiresAt: lot.expiresAt,
                          can: units(lot.canStillGo),
                        })),
                        units(line.quantity),
                      ),
                    }
                  : { quantity: line.quantity }),
                reason: line.reason,
                answerWanted: line.answerWanted,
              };
            }),
          },
          again: async () => {
            const found = await returnOf();
            return found ? { found: { supplierReturn: found } } : {};
          },
        },
      );
      held = made?.supplierReturn;
    }
    if (held && held.status !== "open") continue;
    await make(
      "ship back",
      row.number,
      "POST",
      "/v1/supplier-returns/{id}/ship-back",
      {
        params: { id: held?.id },
        body: {},
        again: movedFrom(returnOf, "open"),
      },
    );
  }

  /** The lent record of a kind carrying the reference as theirs, the latest not cancelled first, in full; or undefined. */
  async function lentOf(kind, reference) {
    const same = [];
    for (const entry of await everyEntry(
      "/v1/lent-records",
      {},
      { kind, search: reference },
      "cursor",
    )) {
      const { lentRecord } = await read("/v1/lent-records/{id}", {
        params: { id: entry.id },
      });
      if (lentRecord.theirReference === reference) same.push(lentRecord);
    }
    return same.find((held) => held.status !== "cancelled") ?? same[0];
  }

  /**
   * A lent record, a loan or a consignment, by the reference it carries,
   * raised and handed over from its place, the lots as the server
   * proposes them (W10, W12); on from its status. The record, or null
   * for one a dry run would raise.
   */
  async function lend(kind, row, day, fields) {
    let record = await lentOf(kind, row.reference);
    if (record) {
      passOver(kind, `${row.reference} (${record.status})`);
    } else {
      const made = await make(
        kind,
        `${row.reference} with ${row.partner}, ${linesLabel(row.lines)}, ${kind === "loan" ? "back" : "report due"} ${day}`,
        "POST",
        "/v1/lent-records",
        {
          body: {
            kind,
            partnerId: partners.get(row.partner),
            ...fields,
            expectedBack: day,
            theirReference: row.reference,
            lines: row.lines.map((line) => ({
              variantId: items.get(line.item),
              quantity: line.quantity,
            })),
          },
          again: async () => {
            const found = await lentOf(kind, row.reference);
            return found ? { found: { lentRecord: found } } : {};
          },
        },
      );
      record = made?.lentRecord ?? null;
    }
    if (record && record.status !== "to_hand_over") return record;
    await make(
      "hand-over",
      `${row.reference} from ${row.from}`,
      "POST",
      "/v1/lent-records/{id}/hand-over",
      {
        params: { id: record?.id },
        body: { fromLocationId: places.get(row.from) },
        again: movedFrom(() => lentOf(kind, row.reference), "to_hand_over"),
      },
    );
    return record;
  }

  // The loans, each handed over, due back the file's days after the run's
  // day; one due on it reads late from the next (W10).
  for (const row of set.loans) {
    await lend("loan", row, daysAfter(today, row.backInDays), {
      purpose: row.purpose,
    });
  }

  // The goods borrowed, each by the reference it carries, kept at a place
  // of ours and never in stock (W11).
  /** The borrowed record carrying the reference, the latest not cancelled first; or undefined. */
  async function borrowedOf(reference) {
    const same = [];
    for (const entry of await everyEntry(
      "/v1/borrowed-records",
      {},
      { search: reference },
      "cursor",
    )) {
      const { borrowedRecord } = await read("/v1/borrowed-records/{id}", {
        params: { id: entry.id },
      });
      if (borrowedRecord.theirReference === reference) {
        same.push(borrowedRecord);
      }
    }
    return same.find((held) => held.status !== "cancelled") ?? same[0];
  }
  for (const row of set.borrowed) {
    const found = await borrowedOf(row.reference);
    if (found) {
      passOver("borrowed", `${row.reference} (${found.status})`);
      continue;
    }
    const day = daysAfter(today, row.backInDays);
    await make(
      "borrowed",
      `${row.reference} from ${row.partner}, ${row.lines.map((line) => `${line.quantity} ${line.item ?? line.description} at ${line.place}`).join(", ")}, give back by ${day}`,
      "POST",
      "/v1/borrowed-records",
      {
        body: {
          partnerId: partners.get(row.partner),
          purpose: row.purpose,
          giveBackBy: day,
          theirReference: row.reference,
          lines: row.lines.map((line) => ({
            ...(line.item
              ? { variantId: items.get(line.item) }
              : { description: line.description }),
            quantity: line.quantity,
            locationId: places.get(line.place),
          })),
        },
        again: async () =>
          (await borrowedOf(row.reference)) ? { found: {} } : {},
      },
    );
  }

  // The consignments, each handed over to its store, its next report due
  // the file's days after the run's day; then each report of what the
  // store sold through the run's day, by its number, at the file's prices
  // (W12).
  for (const row of set.consignments) {
    const record = await lend(
      "consignment",
      row,
      daysAfter(today, row.reportInDays),
      {},
    );
    if (record && !["to_hand_over", "lent"].includes(record.status)) continue;
    /** Whether the record holds a report of the number, not undone. */
    const reportedOn = (found, number) =>
      !!found?.sales.some(
        (sale) => sale.reportNumber === number && !sale.voidedAt,
      );
    for (const report of row.reports ?? []) {
      const label = `${row.reference} ${report.number}`;
      if (reportedOn(record, report.number)) {
        passOver("report sold", label);
        continue;
      }
      await make(
        "report sold",
        `${label}, ${linesLabel(report.lines)} sold through ${today}`,
        "POST",
        "/v1/lent-records/{id}/report-sold",
        {
          params: { id: record?.id },
          body: {
            reportNumber: report.number,
            soldThrough: today,
            lines: report.lines.map((line) => ({
              lineId: lineOf(
                record,
                line.item,
                row.reference,
                "reported sold as the file plans: take the report out of the file.",
              ),
              quantity: line.quantity,
              unitPrice: line.price,
              currency,
            })),
          },
          again: async () =>
            reportedOn(
              await lentOf("consignment", row.reference),
              report.number,
            )
              ? { found: {} }
              : {},
        },
      );
    }
  }

  /**
   * The sheet at a place, the latest not cancelled, in full; or undefined.
   * The list gives the open ones first, then the newest.
   */
  async function sheetOf(path) {
    const entry = (await everyEntry("/v1/count-sheets", {}, {}, "cursor")).find(
      (each) =>
        each.locationId === places.get(path) && each.status !== "cancelled",
    );
    if (!entry) return undefined;
    const { countSheet } = await read("/v1/count-sheets/{id}", {
      params: { id: entry.id },
    });
    return countSheet;
  }

  /** The sheet's line of the file's item and lot. */
  const sheetLine = (sheet, line) =>
    sheet?.lines.find(
      (each) =>
        each.variantId === items.get(line.item) &&
        (each.lotCode ?? undefined) === line.lot,
    );
  /** Whether a line of a sheet holds the file's count. */
  const holds = (held, counted) =>
    held.countedQuantity !== null &&
    units(held.countedQuantity) === units(counted);

  // The count sheets, last, each by its place (ADR-101, R13).
  for (const row of set.countSheets) {
    let sheet = await sheetOf(row.place);
    if (sheet?.status === "submitted") {
      passOver("count sheet", `${row.place} (submitted)`);
      continue;
    }
    if (sheet) {
      // A sheet someone is counting is theirs: go on only with the file's
      // counts, and close none that lacks one.
      const theirs = sheet.lines.some((held) => {
        const line = row.lines.find((each) => sheetLine(sheet, each) === held);
        return line
          ? (sheet.status === "to_review" || held.countedQuantity !== null) &&
              !holds(held, line.counted)
          : held.countedQuantity !== null;
      });
      if (theirs) {
        throw new Stop(
          `The count sheet open at ${row.place} holds counts that are not the file's. Submit or cancel it, then run again.`,
        );
      }
      passOver("count sheet", `${row.place} (${sheet.status})`);
    } else {
      const made = await make(
        "count sheet",
        row.place,
        "POST",
        "/v1/count-sheets",
        {
          body: { locationId: places.get(row.place) },
          again: async () => {
            const found = await sheetOf(row.place);
            return found && found.status !== "submitted"
              ? { found: { countSheet: found } }
              : {};
          },
        },
      );
      sheet = made?.countSheet;
    }

    for (const line of row.lines) {
      const label = `${row.place} ${line.item}${line.lot ? ` lot ${line.lot}` : ""}`;
      const held = sheetLine(sheet, line);
      if (sheet && !held) {
        throw new Stop(
          `The count sheet at ${row.place} has no line for ${label.slice(row.place.length + 1)}, so it cannot be counted as the file plans: take the line out of the file.`,
        );
      }
      if (held && holds(held, line.counted)) {
        passOver("count", label);
        continue;
      }
      await make(
        "count",
        `${label}, ${line.counted}`,
        "PUT",
        "/v1/count-sheets/{id}/lines/{lineId}/count",
        {
          params: { id: sheet?.id, lineId: held?.id },
          body: { countedQuantity: line.counted },
          again: async () => {
            const found = sheetLine(await sheetOf(row.place), line);
            return found && holds(found, line.counted) ? { found: {} } : {};
          },
        },
      );
    }

    if (sheet?.status !== "to_review") {
      await make(
        "finish counting",
        row.place,
        "POST",
        "/v1/count-sheets/{id}/finish-counting",
        {
          params: { id: sheet?.id },
          again: movedFrom(() => sheetOf(row.place), "counting"),
        },
      );
    }
    await make(
      "submit count",
      row.place,
      "POST",
      "/v1/count-sheets/{id}/submit",
      {
        params: { id: sheet?.id },
        again: movedFrom(() => sheetOf(row.place), "to_review"),
      },
    );
  }
}

/**
 * The script's run, from its arguments to its exit code. The tests give
 * their own streams, clock and fill, the last in place of the set's writes:
 * fill({ data, me, today, dryRun, read, make, passOver }).
 */
export async function run(argv, io = {}) {
  const {
    stdin = process.stdin,
    stdout = process.stdout,
    stderr = process.stderr,
    clock = REAL_TIME,
    fill = loadSet,
  } = io;
  const say = (line) => stdout.write(`${line}\n`);

  const options = optionsFrom(argv);
  if (options.help) {
    stdout.write(HELP);
    return 0;
  }
  if (options.wrong) {
    stderr.write(`${options.wrong.join("\n")}\n${USAGE}\n`);
    return 1;
  }

  const { dryRun } = options;
  const report = new Report(say, dryRun);
  const api = connect(options.api, { clock, say, dryRun });
  let last = "DONE";
  try {
    const password = await passwordFrom(options, { stdin, stderr });
    say(`Signing in to ${options.api} as ${options.email}.`);
    await api.signIn(options.email, password);
    const me = await signedIn(api);
    say(
      `Signed in as ${me.name}, ${me.roles.join(", ") || "no role"}, in "${me.organization}".`,
    );

    const fails = guardFails(me.organization, options.org);
    if (fails.length > 0) {
      throw new Stop(
        `The guard refused the organization: ${fails.join("; and ")}. Nothing was written.`,
      );
    }
    say(
      dryRun
        ? "A dry run: it reads, and writes nothing."
        : "Writing: a line for each row.",
    );

    await fill({
      data: options.data,
      me,
      today: dayIn(me.timeZone, clock.now()),
      dryRun,
      read: api.read,
      make: async (kind, label, method, pattern, request) => {
        if (dryRun) {
          report.made(kind, label);
          return null;
        }
        const answer = await api.write(method, pattern, request);
        report.made(kind, label);
        return answer;
      },
      passOver: (kind, label) => report.passedOver(kind, label),
    });
  } catch (error) {
    if (!(error instanceof Stop)) stderr.write(`${error.stack}\n`);
    last = `STOPPED: ${error.message}`;
  }

  try {
    if (await api.signOut()) say("Signed out.");
  } catch (error) {
    say(
      `The sign-out failed, so the session ends only when it expires: ${error.message}`,
    );
  }

  for (const line of report.counts()) say(line);
  if (last === "DONE") {
    if (dryRun) {
      say("Nothing was written: run the same command with --yes to write it.");
    }
    say(
      options.open
        ? `Open ${options.open} to see it.`
        : `Open the site whose API is ${options.api} to see it.`,
    );
  }
  say(last);
  return last === "DONE" ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = await run(process.argv.slice(2));
}
