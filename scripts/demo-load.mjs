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
 * end signs out (POST /v1/auth/logout), after a stop too, so no session
 * is left open.
 *
 * Without --yes it is a dry run: it reads, so its list says what exists
 * and would be passed over, and sends no write but the sign-in and the
 * sign-out. With --yes it makes each row, a line each.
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
 * usable, with the usage line. It refuses, before its first write, an
 * organization whose name does not hold the word Demo, in any case, or
 * that --org does not name exactly (the guard, R2). It can call no route
 * that makes an account or uploads a file (NEVER, R7).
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

/** An http or https address, without its trailing slashes, or null. */
function webAddress(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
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
    address = webAddress(values[flag]);
    if (!address) {
      wrong.push(`--${flag} ${values[flag]} is not an http or https address.`);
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

  /** The request, sent as the header above says, and its answer's JSON. */
  async function send(method, pattern, { params = {}, query, body } = {}) {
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
    if (dryRun && method !== "GET" && path !== SIGN_IN && path !== SIGN_OUT) {
      throw new Error(`${route} is a write, and a dry run sends none.`);
    }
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
      if (TRIED_AGAIN.has(response.status) && failed < BACKOFF.length) {
        await response.body?.cancel();
        const wait = BACKOFF[failed++];
        say(
          `${route} answered ${response.status}: trying again in ${wait} s, ${failed} of ${BACKOFF.length}.`,
        );
        await clock.sleep(wait * 1000);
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

/** The set's rows and their writes: none yet, so a run signs in, guards and reports. */
async function loadSet() {}

/**
 * The script's run, from its arguments to its exit code. The tests give
 * their own streams, clock and fill, the last in place of the set's writes:
 * fill({ data, me, read, make, passOver }).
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
