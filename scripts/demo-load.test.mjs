/**
 * Tests for demo-load.mjs, on Node's own runner: scripts/ sits outside
 * both packages, so neither one's Vitest would find them.
 *
 *     node --test scripts/
 *
 * Each run goes against a stand-in API on a free port, made in the test,
 * which keeps every request it is sent and answers from the routes the
 * test gives it, the session's own (sign-in, who is signed in, sign-out)
 * unless the test says otherwise. As the API does, it refuses a request
 * without the session's cookie, and a write without X-Requested-With.
 * The run is given a clock of its own, whose waits are noted and take no
 * time. The frame's tests give, in place of the set's writes, a fill that
 * reads the places and makes each one missing; the set's tests run the
 * set's own writes against fakeApp, a stand-in that keeps what it is sent
 * for the routes those writes use and answers as the API's shapes say.
 * One test runs the file itself, as node would, with the password on
 * standard input.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder, write } from "./git-fixture.mjs";
import {
  PER_MINUTE,
  USAGE,
  USER_AGENT,
  neverCalled,
  run,
  setWrong,
} from "./demo-load.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "scripts/demo-load.mjs");

const PASSWORD = "correct horse battery staple 42";
const COOKIE = "sid=s3ss10n";

/** The routes every run signs in, reads and signs out by. */
const SIGN_IN = "POST /v1/auth/login";
const ME = "GET /v1/auth/me";
const ROLES = "GET /v1/account/membership";
const SIGN_OUT = "POST /v1/auth/logout";
const SESSION_ROUTES = [SIGN_IN, ME, ROLES, SIGN_OUT];

/** The session's answers, as server/openapi.json gives their shapes. */
const user = { id: "u1", email: "owner@example.com", name: "Pat Example" };
const session = (name) => ({
  [SIGN_IN]: {
    headers: { "set-cookie": `${COOKIE}; Path=/; HttpOnly; SameSite=Lax` },
    body: {
      user: {
        ...user,
        emailVerified: true,
        locale: null,
        organizationId: "o1",
      },
    },
  },
  [ME]: {
    body: {
      user: { ...user, emailVerified: true, locale: null },
      organization: {
        id: "o1",
        name,
        timeZone: "America/Vancouver",
        branding: { expiryWarningDays: 90, expiryCriticalDays: 30 },
        deletionScheduledAt: null,
        deletionStage: null,
      },
      permissions: [],
    },
  },
  [ROLES]: {
    body: {
      roles: [{ name: "Owner", description: null }],
      holdsEverything: true,
      whomToAsk: [],
    },
  },
  [SIGN_OUT]: {
    status: 204,
    headers: {
      "set-cookie": "sid=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    },
  },
});

/** The places the stand-in holds, and its answer to a place made. */
const PLACES = {
  "GET /v1/locations": { body: { items: [{ code: "MAIN" }] } },
  "POST /v1/locations": { status: 201, body: { id: "p2", code: "RTN" } },
};

/** In place of the set's writes: the places read, each one missing made. */
async function places({ read, make, passOver }) {
  const { items } = await read("/v1/locations");
  for (const code of ["MAIN", "RTN"]) {
    if (items.some((place) => place.code === code)) {
      passOver("place", code);
    } else {
      await make("place", code, "POST", "/v1/locations", {
        body: { code },
        again: async () =>
          (await read("/v1/locations")).items.some(
            (place) => place.code === code,
          )
            ? { found: {} }
            : {},
      });
    }
  }
}

/**
 * The stand-in API, answering each route from the answers given: one
 * answer, or a list taken in turn, its last kept, or a function of the
 * request's { params, query, body }; a route may name its ids, as
 * /v1/orders/{id}. `{ text }` answers with text that is not JSON, and
 * `{ drop: true }` drops the connection. Under prefix, as a site puts it
 * under /api.
 */
async function standIn(
  t,
  answers = {},
  { prefix = "", name = "Acme Demo" } = {},
) {
  const routes = { ...session(name), ...answers };
  const requests = [];
  const asked = new Map();
  const server = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const url = new URL(req.url, "http://stand-in");
    const route = `${req.method} ${url.pathname.replace(prefix, "")}`;
    let pattern = route;
    let params = {};
    if (!routes[route]) {
      for (const key of Object.keys(routes)) {
        const ids = new RegExp(
          `^${key.replace(/\{(\w+)\}/g, "(?<$1>[^/]+)")}$`,
        ).exec(route);
        if (ids) {
          pattern = key;
          params = { ...ids.groups };
          break;
        }
      }
    }
    requests.push({ route, pattern, url: req.url, headers: req.headers, text });

    const times = asked.get(route) ?? 0;
    asked.set(route, times + 1);
    const given = routes[pattern];
    let answer = Array.isArray(given)
      ? given[Math.min(times, given.length - 1)]
      : given;
    if (!url.pathname.startsWith(prefix) || !answer) {
      answer = { status: 404, body: { message: `No ${route} here.` } };
    } else if (route !== SIGN_IN && !req.headers.cookie?.includes(COOKIE)) {
      answer = { status: 401, body: { message: "Sign in first." } };
    } else if (req.method !== "GET" && !req.headers["x-requested-with"]) {
      answer = { status: 403, body: { message: "Missing x-requested-with." } };
    } else if (typeof answer === "function") {
      answer = answer({
        params,
        query: Object.fromEntries(url.searchParams),
        body: text ? JSON.parse(text) : undefined,
      });
    }
    if (answer.drop) return req.socket.destroy();

    res.writeHead(answer.status ?? 200, {
      ...(answer.body === undefined
        ? {}
        : { "content-type": "application/json" }),
      ...answer.headers,
    });
    res.end(
      answer.body === undefined ? answer.text : JSON.stringify(answer.body),
    );
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  const address = `http://127.0.0.1:${server.address().port}`;
  return {
    address,
    requests,
    /** The routes asked, in order. */
    routes: () => requests.map((request) => request.route),
    /** The writes but the sign-in and the sign-out, in order, each by the route it matched. */
    writes: () =>
      requests
        .filter(
          (request) =>
            !request.route.startsWith("GET ") &&
            request.route !== SIGN_IN &&
            request.route !== SIGN_OUT,
        )
        .map((request) => request.pattern),
    /** Each write's body, by the route it matched. */
    sent: (pattern) =>
      requests
        .filter((request) => request.pattern === pattern)
        .map((request) => JSON.parse(request.text)),
  };
}

/** A clock whose waits are noted, in seconds, and take no time. */
function clock() {
  let now = 1_800_000_000_000;
  const waits = [];
  return {
    waits,
    now: () => now,
    sleep: async (ms) => {
      waits.push(ms / 1000);
      now += ms;
    },
  };
}

/** A data file, of the set's own shape or none, in a temporary folder. */
function dataFile(t) {
  const root = folder(t, "demo-load");
  write(root, "set.json", "{}\n");
  return path.join(root, "set.json");
}

/** The script, run in this process with the arguments given as they are; fill null for the set's own writes. */
async function runWith(argv, { input = `${PASSWORD}\n`, fill = places } = {}) {
  const out = [];
  const err = [];
  const time = clock();
  const code = await run(argv, {
    stdin: Readable.from([input]),
    stdout: { write: (text) => out.push(text) },
    stderr: { write: (text) => err.push(text) },
    clock: time,
    // null: the set's own writes.
    fill: fill ?? undefined,
  });
  const output = out.join("");
  return {
    code,
    output,
    errors: err.join(""),
    last: output.trimEnd().split("\n").at(-1),
    waits: time.waits,
  };
}

/** The script against the stand-in, signed in as its Owner, the password on standard input. */
const load = (t, api, args = [], options) =>
  runWith(
    [
      "--api",
      api.address,
      "--email",
      "owner@example.com",
      "--org",
      "Acme Demo",
      "--data",
      dataFile(t),
      "--password-stdin",
      ...args,
    ],
    options,
  );

test("a flag missing, empty or unknown stops it with what is wrong and the usage line, sending nothing", async (t) => {
  const api = await standIn(t);

  const none = await runWith([]);
  assert.equal(none.code, 1);
  assert.match(none.errors, /--site, or the API's with --api/);
  assert.match(none.errors, /by --email/);
  assert.match(none.errors, /by --org/);
  assert.ok(none.errors.endsWith(`${USAGE}\n`));

  const empty = await runWith([
    "--api",
    api.address,
    "--email",
    " ",
    "--org",
    "",
    "--data",
    dataFile(t),
  ]);
  assert.equal(empty.code, 1);
  assert.match(empty.errors, /by --email/);
  assert.match(empty.errors, /by --org/);

  const unknown = await runWith(["--api", api.address, "--colour"]);
  assert.equal(unknown.code, 1);
  assert.match(unknown.errors, /Unknown option '--colour'/);
  assert.ok(unknown.errors.endsWith(`${USAGE}\n`));

  const noFile = await runWith([
    "--api",
    api.address,
    "--email",
    "owner@example.com",
    "--org",
    "Acme Demo",
    "--data",
    path.join(folder(t, "demo-load"), "missing.json"),
  ]);
  assert.equal(noFile.code, 1);
  assert.match(noFile.errors, /missing\.json: no such file/);

  assert.deepEqual(api.routes(), []);
});

test("an address that is not http or https, or both kinds at once, stops it", async (t) => {
  const data = dataFile(t);
  const rest = [
    "--email",
    "owner@example.com",
    "--org",
    "Acme Demo",
    "--data",
    data,
  ];

  const ftp = await runWith(["--api", "ftp://example.com", ...rest]);
  assert.equal(ftp.code, 1);
  assert.match(
    ftp.errors,
    /--api ftp:\/\/example\.com is not an http or https address/,
  );

  const bare = await runWith(["--site", "localhost:5173", ...rest]);
  assert.match(
    bare.errors,
    /--site localhost:5173 is not an http or https address/,
  );

  const both = await runWith([
    "--site",
    "https://example.com",
    "--api",
    "http://localhost:3000",
    ...rest,
  ]);
  assert.match(both.errors, /--site or --api, not both/);
  assert.ok(both.errors.endsWith(`${USAGE}\n`));
});

test("plain http stops it, sending nothing, but on localhost, 127.0.0.1 and ::1", async (t) => {
  const data = dataFile(t);
  const rest = [
    "--email",
    "owner@example.com",
    "--org",
    "Acme Demo",
    "--data",
    data,
  ];
  // A real site's address, where an answer would mean the password had gone out.
  const site = await standIn(t);

  for (const flag of ["--site", "--api"]) {
    const plain = await runWith([flag, "http://example.com", ...rest]);
    assert.equal(plain.code, 1);
    assert.match(
      plain.errors,
      new RegExp(
        `${flag} http://example\\.com sends the password unencrypted: give its https address`,
      ),
    );
    assert.equal(plain.output, "");
  }

  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    const local = await runWith([
      "--api",
      `http://${host}:${new URL(site.address).port}`,
      ...rest,
      "--password-stdin",
    ]);
    assert.doesNotMatch(local.errors, /unencrypted/);
  }
  assert.ok(site.routes().includes(SIGN_IN));
});

test("--help prints the usage and each flag, and exits 0", async () => {
  const help = await runWith(["--help"]);
  assert.equal(help.code, 0);
  assert.ok(help.output.startsWith(USAGE));
  for (const flag of [
    "--site",
    "--api",
    "--email",
    "--org",
    "--yes",
    "--data",
    "--password-stdin",
  ]) {
    assert.match(help.output, new RegExp(`  ${flag} `));
  }
});

test("an organization whose name does not hold the word Demo is refused, and no write is received", async (t) => {
  for (const name of ["Acme Ltd", "Demolition Ltd", "Acmedemo"]) {
    const api = await standIn(t, PLACES, { name });
    const refused = await load(t, api, ["--yes", "--org", name]);

    assert.equal(refused.code, 1);
    assert.match(refused.last, /^STOPPED: /);
    assert.match(refused.last, /does not hold the word Demo/);
    assert.match(refused.last, /Nothing was written\./);
    assert.doesNotMatch(refused.last, /--org/);
    assert.deepEqual(api.routes(), SESSION_ROUTES, name);
  }
});

test("a name --org does not give exactly is refused, and no write is received", async (t) => {
  const api = await standIn(t, PLACES, { name: "Acme Demo" });
  const refused = await load(t, api, ["--yes", "--org", "acme demo"]);

  assert.equal(refused.code, 1);
  assert.match(
    refused.last,
    /--org "acme demo" is not its name, "Acme Demo", exactly/,
  );
  assert.match(refused.last, /Nothing was written\./);
  assert.doesNotMatch(refused.last, /word Demo/);
  assert.deepEqual(api.routes(), SESSION_ROUTES);
});

test("a dry run reads, lists what it would make and pass over, and sends no write", async (t) => {
  const api = await standIn(t, PLACES);
  const dry = await load(t, api);

  assert.equal(dry.code, 0);
  assert.deepEqual(api.routes(), [
    SIGN_IN,
    ME,
    ROLES,
    "GET /v1/locations",
    SIGN_OUT,
  ]);
  assert.match(dry.output, /^Passed over place MAIN: it exists$/m);
  assert.match(dry.output, /^Would make place RTN$/m);
  assert.match(dry.output, /^place: 1 to make, 1 passed over$/m);
  assert.match(dry.output, /--yes/);
  assert.equal(dry.last, "DONE");
});

test("with --yes it makes each row missing, a line each, then the counts, the address and DONE", async (t) => {
  const api = await standIn(t, PLACES);
  const written = await load(t, api, ["--yes"]);

  assert.equal(written.code, 0);
  assert.deepEqual(api.routes(), [
    SIGN_IN,
    ME,
    ROLES,
    "GET /v1/locations",
    "POST /v1/locations",
    SIGN_OUT,
  ]);
  const made = api.requests.find((r) => r.route === "POST /v1/locations");
  assert.deepEqual(JSON.parse(made.text), { code: "RTN" });
  assert.equal(made.headers["content-type"], "application/json");
  assert.match(
    written.output,
    /^Signed in as Pat Example, Owner, in "Acme Demo"\.$/m,
  );
  assert.match(written.output, /^Made place RTN$/m);
  assert.match(written.output, /^place: 1 made, 1 passed over$/m);
  assert.match(
    written.output,
    new RegExp(`^Open the site whose API is ${api.address}`, "m"),
  );
  assert.equal(written.last, "DONE");
});

test("--site reaches the API under the site's /api, and gives the site's address to open", async (t) => {
  const api = await standIn(t, PLACES, { prefix: "/api" });
  const data = dataFile(t);
  const written = await runWith([
    "--site",
    `${api.address}/`,
    "--email",
    "owner@example.com",
    "--org",
    "Acme Demo",
    "--data",
    data,
    "--password-stdin",
    "--yes",
  ]);

  assert.equal(written.last, "DONE");
  assert.ok(
    api.requests.every((request) => request.url.startsWith("/api/v1/")),
  );
  assert.match(written.output, new RegExp(`^Open ${api.address}/ `, "m"));
});

test("an answer that is not the API's JSON stops it, saying the address may not be the API", async (t) => {
  const api = await standIn(t, {
    [ME]: { headers: { "content-type": "text/html" }, text: "<!doctype html>" },
  });
  const wrong = await load(t, api, ["--yes"]);

  assert.equal(wrong.code, 1);
  assert.match(
    wrong.last,
    /^STOPPED: GET \/v1\/auth\/me answered 200 with no JSON/,
  );
  assert.match(wrong.last, /--site/);
});

test("a redirect stops it where it is, naming where it leads, and sends the password nowhere else", async (t) => {
  const api = await standIn(t, {
    [SIGN_IN]: {
      status: 308,
      headers: { location: "https://example.com/v1/auth/login" },
    },
  });
  const moved = await load(t, api, ["--yes"]);

  assert.equal(moved.code, 1);
  assert.match(
    moved.last,
    /answered 308, a redirect to https:\/\/example\.com\/v1\/auth\/login/,
  );
  assert.deepEqual(api.routes(), [SIGN_IN]);
});

test("a 429 is waited on as its Retry-After says, 60 seconds when it says nothing, then the request goes on", async (t) => {
  const api = await standIn(t, {
    ...PLACES,
    "POST /v1/locations": [
      {
        status: 429,
        headers: { "retry-after": "7" },
        body: { message: "Too Many Requests" },
      },
      { status: 429, body: { message: "Too Many Requests" } },
      PLACES["POST /v1/locations"],
    ],
  });
  const slowed = await load(t, api, ["--yes"]);

  assert.deepEqual(slowed.waits, [7, 60]);
  assert.match(
    slowed.output,
    /^Waiting 7 s: the site asked to slow down, on POST \/v1\/locations\.$/m,
  );
  assert.match(slowed.output, /^Made place RTN$/m);
  assert.equal(slowed.last, "DONE");
});

test("a 503, a 502 and a dropped connection are tried again after 2, 4 and 8 seconds, then the request goes on", async (t) => {
  const api = await standIn(t, {
    ...PLACES,
    "GET /v1/locations": [
      { status: 503, body: { message: "Service Unavailable" } },
      { status: 502 },
      { drop: true },
      PLACES["GET /v1/locations"],
    ],
  });
  const waking = await load(t, api, ["--yes"]);

  assert.deepEqual(waking.waits, [2, 4, 8]);
  assert.match(
    waking.output,
    /^GET \/v1\/locations answered 503: trying again in 2 s, 1 of 5\.$/m,
  );
  assert.match(
    waking.output,
    /^GET \/v1\/locations: the connection dropped .*trying again in 8 s, 3 of 5\.$/m,
  );
  assert.equal(waking.last, "DONE");
});

test("a 503 five times tried again stops the run, signed out", async (t) => {
  const api = await standIn(t, {
    ...PLACES,
    "GET /v1/locations": {
      status: 503,
      body: { message: "Service Unavailable" },
    },
  });
  const down = await load(t, api, ["--yes"]);

  assert.deepEqual(down.waits, [2, 4, 8, 16, 32]);
  assert.equal(down.code, 1);
  assert.equal(
    down.last,
    "STOPPED: GET /v1/locations answered 503: Service Unavailable",
  );
  assert.equal(api.routes().filter((r) => r === "GET /v1/locations").length, 6);
  assert.equal(api.routes().at(-1), SIGN_OUT);
});

test("any other refusal, as a 409, stops the run at once with its route, status and message, signed out", async (t) => {
  const api = await standIn(t, {
    ...PLACES,
    "POST /v1/locations": {
      status: 409,
      body: {
        message: "A place with the code RTN is already here.",
        requestId: "r-42",
      },
    },
  });
  const refused = await load(t, api, ["--yes"]);

  assert.equal(refused.code, 1);
  assert.deepEqual(refused.waits, []);
  assert.equal(
    refused.last,
    "STOPPED: POST /v1/locations answered 409: A place with the code RTN is already here. (reference r-42)",
  );
  assert.match(refused.output, /^Passed over place MAIN: it exists$/m);
  assert.match(refused.output, /^place: 0 made, 1 passed over$/m);
  assert.deepEqual(api.routes(), [
    SIGN_IN,
    ME,
    ROLES,
    "GET /v1/locations",
    "POST /v1/locations",
    SIGN_OUT,
  ]);
});

test("each route is paced to 90 requests a minute, whatever its ids, and another route is not held back", async (t) => {
  const api = await standIn(t, {
    "GET /v1/locations/1": { body: {} },
    "GET /v1/locations/2": { body: {} },
    "GET /v1/partners": { body: {} },
  });
  const many = await load(t, api, [], {
    fill: async ({ read }) => {
      for (let n = 0; n < PER_MINUTE; n++) {
        await read("/v1/locations/{id}", { params: { id: (n % 2) + 1 } });
      }
      await read("/v1/partners");
      await read("/v1/locations/{id}", { params: { id: 1 } });
    },
  });

  assert.equal(many.last, "DONE");
  assert.deepEqual(many.waits, [60]);
  assert.match(
    many.output,
    /^Waiting 60 s: 90 requests a minute on GET \/v1\/locations\/\{id\}/m,
  );
  assert.equal(api.routes().indexOf("GET /v1/partners"), 3 + PER_MINUTE);
});

test("--password-stdin reads the first line alone, and an empty one stops it before sending anything", async (t) => {
  const api = await standIn(t, PLACES);
  await load(t, api, [], { input: `${PASSWORD}\nthe second line\n` });
  const signIn = api.requests.find((r) => r.route === SIGN_IN);
  assert.deepEqual(JSON.parse(signIn.text), {
    email: "owner@example.com",
    password: PASSWORD,
    keepSignedIn: false,
  });

  const quiet = await standIn(t, PLACES);
  const none = await load(t, quiet, [], { input: "" });
  assert.equal(none.code, 1);
  assert.match(
    none.last,
    /^STOPPED: Standard input's first line holds no password/,
  );
  assert.deepEqual(quiet.routes(), []);
});

test("every request names the script by a user agent of its own, the same each run", async (t) => {
  const api = await standIn(t, PLACES);
  await load(t, api, ["--yes"]);
  await load(t, api);

  const agents = new Set(
    api.requests.map((request) => request.headers["user-agent"]),
  );
  assert.deepEqual([...agents], [USER_AGENT]);
  assert.match(USER_AGENT, /^demo-load /);
});

test("the password appears in neither output, nor in any request but the sign-in's body", async (t) => {
  const done = await standIn(t, PLACES);
  const refused = await standIn(t, {
    [SIGN_IN]: {
      status: 401,
      body: { message: "That email and password do not match an account." },
    },
  });
  for (const api of [done, refused]) {
    const run = await load(t, api, ["--yes"]);
    assert.ok(!run.output.includes(PASSWORD));
    assert.ok(!run.errors.includes(PASSWORD));
    for (const request of api.requests) {
      const seen = JSON.stringify({ ...request, text: undefined });
      assert.ok(!seen.includes(PASSWORD), request.route);
      if (request.route !== SIGN_IN)
        assert.ok(!request.text.includes(PASSWORD));
    }
  }
});

test("the sign-out is sent last, after DONE's work and after a stop, but not when the sign-in failed", async (t) => {
  const done = await standIn(t, PLACES);
  assert.equal((await load(t, done, ["--yes"])).last, "DONE");
  assert.equal(done.routes().at(-1), SIGN_OUT);

  const stopped = await standIn(t, PLACES);
  const thrown = await load(t, stopped, ["--yes"], {
    fill: async () => {
      throw new Error("a fault in the set's writes");
    },
  });
  assert.equal(thrown.last, "STOPPED: a fault in the set's writes");
  assert.equal(stopped.routes().at(-1), SIGN_OUT);

  const refused = await standIn(t, {
    [SIGN_IN]: { status: 401, body: { message: "Wrong password." } },
  });
  const out = await load(t, refused, ["--yes"]);
  assert.equal(
    out.last,
    "STOPPED: POST /v1/auth/login answered 401: Wrong password.",
  );
  assert.deepEqual(refused.routes(), [SIGN_IN]);
});

test("it never calls a route that makes an account or uploads a file", async (t) => {
  const openapi = JSON.parse(
    readFileSync(path.join(ROOT, "server/openapi.json"), "utf8"),
  );
  const forbidden = Object.entries(openapi.paths).flatMap(([route, methods]) =>
    Object.entries(methods)
      .filter(([, operation]) =>
        /^(AuthController_register|InvitationsController_(invite|accept|resend|copyLink)|FilesController_upload|AccountController_setPhoto|ProductsController_addImage)/.test(
          operation.operationId,
        ),
      )
      .map(() => route),
  );
  assert.ok(forbidden.length >= 9, forbidden.join(", "));
  for (const route of forbidden) {
    assert.ok(neverCalled(route.replace(/\{\w+\}/g, "x1")), route);
  }
  for (const route of [
    "/v1/auth/login",
    "/v1/auth/me",
    "/v1/account/membership",
    "/v1/auth/logout",
    "/v1/locations",
  ]) {
    assert.equal(neverCalled(route), null, route);
  }

  const api = await standIn(t, {
    "POST /v1/files/product-image": { status: 201, body: {} },
  });
  const upload = await load(t, api, ["--yes"], {
    fill: ({ make }) =>
      make("image", "VC-60", "POST", "/v1/files/product-image", { body: {} }),
  });
  assert.equal(upload.code, 1);
  assert.match(
    upload.last,
    /^STOPPED: POST \/v1\/files\/product-image uploads a file/,
  );
  assert.deepEqual(api.routes(), SESSION_ROUTES);
});

test("run as node runs it, it reads the password from standard input and exits 0 with DONE", async (t) => {
  const api = await standIn(t);
  const child = spawn(
    process.execPath,
    [
      SCRIPT,
      "--api",
      api.address,
      "--email",
      "owner@example.com",
      "--org",
      "Acme Demo",
      "--data",
      dataFile(t),
      "--password-stdin",
    ],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  let output = "";
  let errors = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (errors += chunk));
  child.stdin.end(`${PASSWORD}\n`);
  const code = await new Promise((resolve) => child.on("close", resolve));

  assert.equal(code, 0, errors);
  assert.equal(output.trimEnd().split("\n").at(-1), "DONE");
  assert.ok(!output.includes(PASSWORD) && !errors.includes(PASSWORD));
  assert.deepEqual(api.routes(), SESSION_ROUTES);
});

/** The set the script loads unless --data names another. */
const SET = path.join(ROOT, "scripts/demo-set.json");

/** The run's day at the test clock's time, in the organization's zone. */
const TODAY = "2027-01-15";

/**
 * A stand-in for the routes the set's writes use, keeping what it is
 * sent: the organization's base currency, registered address and tax
 * number, its tax codes, places, items, partners and their addresses,
 * stock and what of it waits for a cost, reorder points, orders, with
 * their receipts, pick lists and shipments, invoices, licences, recipes
 * and production runs, with what each run was issued and made, a sale's
 * return authorizations and the goods back on it, returns to suppliers
 * and what each shipped back from where, lent records with each
 * hand-over and report sold, and borrowed records. Its refusals are the
 * API's that the writes could meet: a code or a name twice, a status
 * that cannot follow, more than was ordered, a shipment invoiced twice,
 * an invoice issued without its papers, a licence's number twice for its
 * authority, a recipe promoted that is not a draft, a run released at or
 * from a place with places inside it or from one short of a component, a
 * batch expiring after the run's earliest lot, more back than the
 * customer holds or the purchase received, a tracked line returned by
 * its quantity, a return shipped back twice, a day already past, a
 * record handed over twice or short, a report of more than is with the
 * store or with no price; a second recipe for an item is its next
 * version, as the API numbers them, and a second output, return, record
 * or report adds to the first, nothing refusing it. refuse, drop and
 * lose name, for a route, which of its calls is refused with a 409, made and
 * its connection dropped, or made and answered 504 as a proxy that lost
 * the answer would; holds, what the organization holds before the run.
 */
function fakeApp({ refuse = {}, drop = {}, lose = {}, holds = {} } = {}) {
  const state = {
    baseCurrency: null,
    address: null,
    taxNumber: null,
    taxCodes: [],
    places: [],
    variants: [],
    partners: [],
    addresses: [],
    stock: [],
    points: [],
    orders: [],
    invoices: [],
    licences: [],
    boms: [],
    runs: [],
    rmas: [],
    supplierReturns: [],
    lent: [],
    borrowed: [],
    countSheets: [],
    ...holds,
  };
  let next = 0;
  const id = (kind) => `${kind}-${++next}`;
  const four = (amount) => amount.toFixed(4);
  const refused = (message) => ({ status: 409, body: { message } });
  const orderOf = (params) => state.orders.find((o) => o.id === params.id);
  const sheetById = (sheetId) =>
    state.countSheets.find((sheet) => sheet.id === sheetId);
  const invoiceOf = (invoice) => ({
    id: invoice.id,
    number: invoice.number,
    status: invoice.status,
    orderId: invoice.orderId,
    shipmentId: invoice.shipmentId,
    partnerId: invoice.partnerId,
    currency: invoice.currency,
    invoiceDate: invoice.invoiceDate,
  });
  const detail = (order) => ({
    id: order.id,
    number: order.number,
    direction: order.direction,
    partnerId: order.partnerId,
    reference: order.reference,
    expectedAt: order.expectedAt,
    status: order.status,
    fullyFulfilled: order.lines.every((line) => line.fulfilled >= line.ordered),
    pickList: order.pickLists.at(-1) ?? null,
    lines: order.lines.map((line) => ({
      id: line.id,
      variantId: line.variantId,
      sku: line.sku,
      unitPrice: line.unitPrice,
      currency: line.currency,
      quantityOrdered: four(line.ordered),
      quantityFulfilled: four(line.fulfilled),
      quantityOutstanding: four(line.ordered - line.fulfilled),
    })),
  });

  const runOf = (params) => state.runs.find((r) => r.id === params.id);
  const rmaOf = (params) => state.rmas.find((r) => r.id === params.id);
  const rmaDetail = (rma) => ({
    id: rma.id,
    number: rma.number,
    status: rma.status,
    orderId: rma.orderId,
    reason: rma.reason,
    expectsGoods: rma.expectsGoods,
    lines: rma.lines.map((line) => ({
      id: line.id,
      orderLineId: line.orderLineId,
      quantity: four(line.quantity),
      resolution: line.resolution,
      quantityReceived: four(line.received),
      quantityCredited: "0.0000",
    })),
  });
  /** What came back of a sale's line, on every return. */
  const returnedOf = (order, line) =>
    order.returns
      .flatMap((r) => r.lines)
      .filter((l) => l.lineId === line.id)
      .reduce((sum, l) => sum + l.quantity, 0);
  /** What a purchase's returns not cancelled hold of an item. */
  const onReturns = (order, variantId) =>
    state.supplierReturns
      .filter((r) => r.orderId === order.id && r.status !== "cancelled")
      .flatMap((r) => r.lines)
      .filter((l) => l.variantId === variantId)
      .reduce((sum, l) => sum + l.quantity, 0);
  const supplierReturnOf = (held) => ({
    id: held.id,
    number: held.number,
    status: held.status,
    partnerId: held.partnerId,
    orderId: held.orderId,
    supplierReturnNumber: held.supplierReturnNumber,
  });
  /** 0 for a place marked not available, 1 for one available: the former first. */
  const placeAvailable = (placeId) =>
    state.places.find((p) => p.id === placeId).isAvailable ? 1 : 0;
  const lentOf = (params) => state.lent.find((r) => r.id === params.id);
  const lentDetail = (record) => ({
    id: record.id,
    number: record.number,
    kind: record.kind,
    status: record.status,
    partnerId: record.partnerId,
    purpose: record.purpose,
    expectedBack: record.expectedBack,
    theirReference: record.theirReference,
    fromLocationId: record.fromLocationId,
    lines: record.lines.map((line) => ({
      id: line.id,
      variantId: line.variantId,
      sku: line.sku,
      quantity: four(line.quantity),
      sold: four(line.sold),
    })),
    sales: record.sales.map((sale) => ({
      orderId: sale.orderId,
      reportNumber: sale.reportNumber,
      soldThrough: sale.soldThrough,
      invoice: sale.invoice,
      voidedAt: sale.voidedAt,
    })),
  });
  /** A released run's latest day for a new batch: its earliest lot issued. */
  const runExpiry = (run) => {
    const [lot] = run.issued
      .filter((moved) => moved.expiresAt)
      .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
    return run.status === "released" && lot
      ? {
          expiresBy: lot.expiresAt,
          lotId: `lot-${lot.lot}`,
          code: lot.lot,
          expiredAsMade: false,
        }
      : null;
  };
  const runDetail = (run) => ({
    id: run.id,
    outputVariantId: run.outputVariantId,
    bomId: run.bomId,
    locationId: run.locationId,
    reference: run.reference,
    quantityPlanned: four(run.planned),
    quantityProduced: four(run.produced),
    status: run.status,
    outputExpiry: runExpiry(run),
  });

  const handlers = {
    "GET /v1/count-sheets": () => ({
      body: {
        entries: state.countSheets.map((sheet) => ({
          id: sheet.id,
          locationId: sheet.locationId,
          status: sheet.status,
        })),
        nextCursor: null,
      },
    }),
    "GET /v1/count-sheets/{id}": ({ params }) => ({
      body: { countSheet: sheetById(params.id) },
    }),
    "POST /v1/count-sheets": ({ body }) => {
      const lines = new Map();
      for (const pile of state.stock) {
        if (pile.locationId !== body.locationId) continue;
        const at = `${pile.variantId} ${pile.lot}`;
        const line = lines.get(at) ?? {
          variantId: pile.variantId,
          lotCode: pile.lot,
          book: 0,
        };
        line.book += pile.quantity;
        lines.set(at, line);
      }
      const sheet = {
        id: id("count-sheet"),
        locationId: body.locationId,
        status: "counting",
        lines: [...lines.values()]
          .filter((line) => line.book > 0)
          .map((line) => ({
            id: id("count-line"),
            ...line,
            countedQuantity: null,
          })),
      };
      state.countSheets.push(sheet);
      return { status: 201, body: { countSheet: sheet } };
    },
    "PUT /v1/count-sheets/{id}/lines/{lineId}/count": ({ params, body }) => {
      const sheet = sheetById(params.id);
      if (sheet.status !== "counting") {
        return refused("Counting is finished.");
      }
      const line = sheet.lines.find((each) => each.id === params.lineId);
      line.countedQuantity = four(Number(body.countedQuantity));
      return { body: { line } };
    },
    "POST /v1/count-sheets/{id}/finish-counting": ({ params }) => {
      const sheet = sheetById(params.id);
      if (sheet.status !== "counting") {
        return refused("Counting is finished.");
      }
      sheet.status = "to_review";
      return { body: { countSheet: sheet } };
    },
    "POST /v1/count-sheets/{id}/submit": ({ params }) => {
      const sheet = sheetById(params.id);
      if (sheet.status !== "to_review") return refused("Not to review.");
      sheet.status = "submitted";
      return { body: { countSheet: sheet } };
    },
    "GET /v1/organization": () => ({
      body: {
        organization: {
          id: "o1",
          name: "Acme Demo",
          taxRegistrationNumber: state.taxNumber,
          address: state.address,
          baseCurrency: state.baseCurrency,
          expiryWarningDays: 90,
        },
      },
    }),
    "PATCH /v1/organization": ({ body }) => {
      if (body.baseCurrency !== undefined) {
        state.baseCurrency = body.baseCurrency;
      }
      if (body.taxRegistrationNumber !== undefined) {
        state.taxNumber = body.taxRegistrationNumber;
      }
      return { status: 204 };
    },
    "PUT /v1/organization/address": ({ body }) => {
      state.address = {
        line1: body.line1,
        line2: body.line2 ?? null,
        city: body.city ?? null,
        region: body.region ?? null,
        postalCode: body.postalCode ?? null,
        country: body.country,
      };
      return { status: 204 };
    },
    "GET /v1/tax-codes": () => ({ body: { taxCodes: state.taxCodes } }),
    "POST /v1/tax-codes": ({ body }) => {
      if (state.taxCodes.some((code) => code.name === body.name)) {
        return refused("A tax code with that name already exists.");
      }
      const taxCode = {
        id: id("tax-code"),
        name: body.name,
        isActive: true,
        components: body.components.map((tax) => ({
          id: id("tax"),
          name: tax.name,
          rate: tax.rate,
        })),
      };
      state.taxCodes.push(taxCode);
      return { status: 201, body: { taxCode } };
    },
    "GET /v1/locations": () => ({ body: state.places }),
    "POST /v1/locations": ({ body }) => {
      const parentId = body.parentId ?? null;
      if (
        state.places.some(
          (p) => p.code === body.code && p.parentId === parentId,
        )
      ) {
        return refused(`A place with the code ${body.code} is already here.`);
      }
      const place = {
        id: id("place"),
        type: body.type,
        name: body.name,
        code: body.code,
        parentId,
        isAvailable: true,
        isActive: true,
      };
      state.places.push(place);
      return { status: 201, body: { location: place } };
    },
    "PATCH /v1/locations/{id}": ({ params, body }) => {
      Object.assign(
        state.places.find((p) => p.id === params.id),
        body,
      );
      return { status: 204 };
    },
    "GET /v1/products/variants": () => ({ body: state.variants }),
    "POST /v1/products": ({ body }) => {
      if (state.variants.some((v) => v.sku === body.variant.sku)) {
        return refused(`${body.variant.sku} is already an item's code.`);
      }
      const variant = {
        id: id("variant"),
        productId: id("product"),
        sku: body.variant.sku,
        productName: body.name,
        type: body.type,
        unitOfMeasure: body.variant.unitOfMeasure ?? "each",
        tracksLots: !!body.variant.tracksLots,
      };
      state.variants.push(variant);
      return {
        status: 201,
        body: {
          product: {
            id: variant.productId,
            variants: [{ id: variant.id, sku: variant.sku }],
          },
        },
      };
    },
    "GET /v1/partners": () => ({ body: state.partners }),
    "POST /v1/partners": ({ body }) => {
      const partner = { id: id("partner"), ...body };
      state.partners.push(partner);
      return { status: 201, body: { partner } };
    },
    "GET /v1/partners/{partnerId}/addresses": ({ params }) => ({
      body: state.addresses.filter((a) => a.partnerId === params.partnerId),
    }),
    "POST /v1/partners/{partnerId}/addresses": ({ params, body }) => {
      const address = {
        id: id("address"),
        partnerId: params.partnerId,
        label: body.label ?? null,
        line1: body.line1,
        line2: body.line2 ?? null,
        city: body.city ?? null,
        region: body.region ?? null,
        postalCode: body.postalCode ?? null,
        country: body.country,
        isBilling: !!body.isBilling,
        isShipping: !!body.isShipping,
        isDefault: !!body.isDefault,
        isActive: true,
      };
      state.addresses.push(address);
      return { status: 201, body: { address } };
    },
    "GET /v1/stock/by-code/{variantId}/places": ({ params, query }) => {
      const here = new Map();
      for (const pile of state.stock) {
        if (pile.variantId !== params.variantId) continue;
        if (query.locationId && pile.locationId !== query.locationId) continue;
        here.set(
          pile.locationId,
          (here.get(pile.locationId) ?? 0) + pile.quantity,
        );
      }
      return {
        body: {
          places: [...here].map(([locationId, onHand]) => ({
            locationId,
            onHand: four(onHand),
          })),
        },
      };
    },
    // Opening stock arrives with no cost, so it waits for one (W4).
    "POST /v1/stock/movements": ({ body }) => {
      const opening =
        body.reason === "receipt" && body.reasonDetail === "opening";
      state.stock.push({
        variantId: body.variantId,
        locationId: body.toLocationId,
        lot: body.lot?.code ?? null,
        expiresAt: body.lot?.expiresAt ?? null,
        quantity: Number(body.quantity),
        reason: body.reason,
        reasonDetail: body.reasonDetail,
        ...(opening ? { valuationId: id("valuation"), cost: null } : {}),
      });
      return {
        status: 201,
        body: {
          movement: { id: id("movement") },
          needsCost: opening,
          lotCode: body.lot?.code ?? null,
        },
      };
    },
    "GET /v1/costs/needs-cost": () => ({
      body: {
        entries: state.stock
          .filter((pile) => pile.valuationId && !pile.cost)
          .map((pile) => ({
            id: pile.valuationId,
            kind: "movement",
            reason: pile.reason,
            reasonDetail: pile.reasonDetail,
            sku: state.variants.find((v) => v.id === pile.variantId).sku,
            variantId: pile.variantId,
            lotCode: pile.lot,
            quantity: four(pile.quantity),
            takesCost: true,
          }))
          .reverse(),
        nextCursor: null,
      },
    }),
    "PUT /v1/costs/valuations/{id}": ({ params, body }) => {
      const pile = state.stock.find((p) => p.valuationId === params.id);
      if (!pile) return { status: 404, body: { message: "No such valuation" } };
      pile.cost = { unitPrice: body.unitPrice, currency: body.currency };
      return {
        body: {
          cost: {
            valuationId: pile.valuationId,
            value: four(pile.quantity * Number(body.unitPrice)),
            held: four(pile.quantity),
            issued: "0.0000",
            followed: [],
          },
        },
      };
    },
    "GET /v1/stock/reorder-points": ({ query }) => ({
      body: {
        entries: state.points.filter((p) => p.sku.includes(query.search ?? "")),
        nextCursor: null,
      },
    }),
    "POST /v1/stock/reorder-points/{variantId}": ({ params, body }) => {
      const variant = state.variants.find((v) => v.id === params.variantId);
      if (state.points.some((p) => p.variantId === variant.id)) {
        return refused(`${variant.sku} already has a reorder point.`);
      }
      state.points.push({ variantId: variant.id, sku: variant.sku, ...body });
      return { status: 204 };
    },
    "GET /v1/orders": ({ query }) => ({
      body: {
        entries: state.orders
          .filter(
            (o) =>
              o.direction === query.direction &&
              (o.reference ?? "").includes(query.search),
          )
          .map((o) => ({
            id: o.id,
            number: o.number,
            direction: o.direction,
            status: o.status,
            reference: o.reference,
          })),
        nextCursor: null,
      },
    }),
    "POST /v1/orders": ({ body }) => {
      const order = {
        id: id("order"),
        number: `${body.direction === "purchase" ? "PO" : "SO"}-${state.orders.length + 1}`,
        direction: body.direction,
        partnerId: body.partnerId,
        reference: body.reference ?? null,
        expectedAt: body.expectedAt ?? null,
        status: "draft",
        lines: body.lines.map((line) => ({
          id: id("line"),
          variantId: line.variantId,
          sku: state.variants.find((v) => v.id === line.variantId).sku,
          ordered: Number(line.quantityOrdered),
          fulfilled: 0,
          unitPrice: line.unitPrice,
          currency: line.currency,
        })),
        receipts: [],
        pickLists: [],
        shipments: [],
        returns: [],
      };
      state.orders.push(order);
      return { status: 201, body: { order: detail(order) } };
    },
    "GET /v1/orders/{id}": ({ params }) => ({ body: detail(orderOf(params)) }),
    "PATCH /v1/orders/{id}": ({ params, body }) => {
      const order = orderOf(params);
      const from = { confirmed: ["draft"], fulfilled: ["confirmed"] };
      if (
        body.status !== order.status &&
        !from[body.status]?.includes(order.status)
      ) {
        return refused(
          `An order cannot go from ${order.status} to ${body.status}`,
        );
      }
      order.status = body.status;
      return { status: 204 };
    },
    "GET /v1/orders/{id}/receipts": ({ params }) => ({
      body: { entries: orderOf(params).receipts, nextCursor: null },
    }),
    "POST /v1/orders/{id}/lines/{lineId}/receipts": ({ params, body }) => {
      const order = orderOf(params);
      const line = order.lines.find((l) => l.id === params.lineId);
      const quantity = Number(body.quantity);
      if (order.status !== "confirmed")
        return refused("Only a confirmed purchase is received.");
      if (line.fulfilled + quantity > line.ordered)
        return refused("More than was ordered.");
      line.fulfilled += quantity;
      order.receipts.push({
        id: id("receipt"),
        currentSku: line.sku,
        lotCode: body.lot?.code ?? null,
        lotExpiresAt: body.lot?.expiresAt ?? null,
        toLocationId: body.toLocationId,
        received: four(quantity),
      });
      state.stock.push({
        variantId: line.variantId,
        locationId: body.toLocationId,
        lot: body.lot?.code ?? null,
        expiresAt: body.lot?.expiresAt ?? null,
        quantity,
      });
      return {
        status: 201,
        body: {
          movement: {},
          needsCost: false,
          lotCode: body.lot?.code ?? null,
        },
      };
    },
    "POST /v1/orders/{id}/pick-lists": ({ params, body }) => {
      const order = orderOf(params);
      if (order.status !== "confirmed")
        return refused("Only a confirmed sale is picked.");
      const pickList = {
        id: id("pick"),
        number: order.pickLists.length + 1,
        locationId: body.fromLocationId,
      };
      order.pickLists.push(pickList);
      return { status: 201, body: { pickList } };
    },
    "POST /v1/orders/{id}/shipments": ({ params, body }) => {
      const order = orderOf(params);
      if (order.status !== "confirmed")
        return refused("Only a confirmed sale ships.");
      for (const sent of body.lines) {
        const line = order.lines.find((l) => l.id === sent.lineId);
        if (line.fulfilled + Number(sent.quantity) > line.ordered) {
          return refused("More than was ordered.");
        }
      }
      for (const sent of body.lines) {
        order.lines.find((l) => l.id === sent.lineId).fulfilled += Number(
          sent.quantity,
        );
      }
      const shipment = { id: id("shipment"), ...body };
      order.shipments.push(shipment);
      return {
        status: 201,
        body: {
          counts: { orderLines: body.lines.length, shelves: 1 },
          shipment: { id: shipment.id },
        },
      };
    },
    // Newest first, as the API lists them.
    "GET /v1/orders/{id}/shipments": ({ params }) => ({
      body: orderOf(params)
        .shipments.map((shipment) => ({
          id: shipment.id,
          fromLocationId: shipment.fromLocationId,
          voidedAt: null,
          pickedBy: shipment.pickedBy,
        }))
        .reverse(),
    }),
    "GET /v1/invoices": ({ query }) => ({
      body: {
        entries: state.invoices
          .filter((i) => !query.orderId || i.orderId === query.orderId)
          .map(invoiceOf),
        nextCursor: null,
      },
    }),
    "POST /v1/invoices": ({ body }) => {
      const order = state.orders.find((o) =>
        o.shipments.some((s) => s.id === body.shipmentId),
      );
      if (!order) return { status: 404, body: { message: "No such shipment" } };
      if (
        state.invoices.some(
          (i) => i.shipmentId === body.shipmentId && i.status !== "voided",
        )
      ) {
        return refused("That shipment already has an invoice.");
      }
      if (
        body.taxCodeId &&
        !state.taxCodes.some((c) => c.id === body.taxCodeId && c.isActive)
      ) {
        return { status: 404, body: { message: "No such tax code" } };
      }
      const shipment = order.shipments.find((s) => s.id === body.shipmentId);
      const invoice = {
        id: id("invoice"),
        number: null,
        status: "draft",
        orderId: order.id,
        shipmentId: shipment.id,
        partnerId: order.partnerId,
        currency: order.lines[0].currency,
        invoiceDate: null,
        lines: shipment.lines.map((sent) => {
          const line = order.lines.find((l) => l.id === sent.lineId);
          return {
            orderLineId: line.id,
            sku: line.sku,
            quantity: sent.quantity,
            unitPrice: line.unitPrice,
            taxCodeId: body.taxCodeId ?? null,
          };
        }),
      };
      state.invoices.push(invoice);
      return {
        status: 201,
        body: { invoice: { ...invoiceOf(invoice), lines: invoice.lines } },
      };
    },
    // Refused as the API refuses it: a tax code on every line, the
    // organization's address, the customer's billing address, and the
    // tax number where it charges tax.
    "POST /v1/invoices/{id}/issue": ({ params, body }) => {
      const invoice = state.invoices.find((i) => i.id === params.id);
      if (invoice.status !== "draft") {
        return refused("Only a draft invoice can be issued.");
      }
      if (invoice.lines.some((line) => !line.taxCodeId)) {
        return refused("A line has no tax code — choose one, or Exempt");
      }
      if (!state.address) {
        return refused(
          "Set the organization’s registered address before issuing — every invoice prints it",
        );
      }
      if (
        !state.addresses.some(
          (a) => a.partnerId === invoice.partnerId && a.isBilling && a.isActive,
        )
      ) {
        return refused("The customer has no billing address — add one");
      }
      const charges = invoice.lines.some((line) =>
        state.taxCodes
          .find((code) => code.id === line.taxCodeId)
          .components.some((tax) => Number(tax.rate) > 0),
      );
      if (charges && !state.taxNumber) {
        return refused(
          "Set the organization’s tax number before issuing — an invoice that charges tax prints it",
        );
      }
      invoice.status = "issued";
      invoice.number = `INV-${state.invoices.filter((i) => i.number).length + 1}`;
      invoice.invoiceDate = body.invoiceDate;
      return {
        body: { invoice: { ...invoiceOf(invoice), lines: invoice.lines } },
      };
    },
    "GET /v1/product-licences": () => ({ body: state.licences }),
    "POST /v1/product-licences": ({ body }) => {
      if (
        state.licences.some(
          (l) => l.number === body.number && l.authority === body.authority,
        )
      ) {
        return refused("That number is already recorded for that authority");
      }
      const licence = {
        id: id("licence"),
        number: body.number,
        authority: body.authority,
        isActive: true,
        issuedAt: body.issuedAt ?? null,
        expiresAt: body.expiresAt ?? null,
        notes: body.notes ?? null,
      };
      state.licences.push(licence);
      return { status: 201, body: { licence } };
    },
    // Newest version first, as the API lists them.
    "GET /v1/boms": ({ query }) => ({
      body: state.boms
        .filter((b) => b.outputVariantId === query.outputVariantId)
        .map(({ lines, ...bom }) => bom)
        .reverse(),
    }),
    "POST /v1/boms": ({ body }) => {
      if (
        body.licenceId &&
        !state.licences.some((l) => l.id === body.licenceId)
      ) {
        return {
          status: 400,
          body: {
            message: "That licence no longer exists. Choose another one.",
          },
        };
      }
      const bom = {
        id: id("bom"),
        outputVariantId: body.outputVariantId,
        outputQuantity: four(Number(body.outputQuantity)),
        version:
          state.boms.filter((b) => b.outputVariantId === body.outputVariantId)
            .length + 1,
        status: "draft",
        licenceId: body.licenceId ?? null,
        notes: null,
        lines: body.lines.map((line) => ({
          id: id("bom-line"),
          componentVariantId: line.componentVariantId,
          quantity: four(Number(line.quantity)),
          supplyType: "stocked",
          notes: null,
        })),
      };
      state.boms.push(bom);
      return { status: 201, body: { bom: { ...bom, licenceLocked: false } } };
    },
    "POST /v1/boms/{id}/promote": ({ params }) => {
      const bom = state.boms.find((b) => b.id === params.id);
      if (bom.status !== "draft") {
        return refused(
          `A ${bom.status} BOM cannot be promoted — create a new version instead`,
        );
      }
      for (const other of state.boms) {
        if (
          other.outputVariantId === bom.outputVariantId &&
          other.status === "active"
        ) {
          other.status = "archived";
        }
      }
      bom.status = "active";
      return { status: 204 };
    },
    // Newest first, as the API lists them.
    "GET /v1/production-orders": ({ query }) => ({
      body: {
        entries: state.runs
          .filter((run) => (run.reference ?? "").includes(query.search ?? ""))
          .map((run) => ({
            id: run.id,
            outputVariantId: run.outputVariantId,
            reference: run.reference,
            status: run.status,
          }))
          .reverse(),
        nextCursor: null,
      },
    }),
    "POST /v1/production-orders": ({ body }) => {
      const bom = state.boms.find((b) => b.id === body.bomId);
      if (bom && bom.outputVariantId !== body.outputVariantId) {
        return {
          status: 400,
          body: {
            message: "That BOM makes a different variant than this run",
          },
        };
      }
      const run = {
        id: id("run"),
        outputVariantId: body.outputVariantId,
        bomId: body.bomId ?? null,
        locationId: body.locationId,
        reference: body.reference ?? null,
        planned: Number(body.quantityPlanned),
        produced: 0,
        status: "draft",
        released: null,
        issued: [],
        outputs: [],
        closed: null,
      };
      state.runs.push(run);
      return { status: 201, body: { productionOrder: runDetail(run) } };
    },
    "GET /v1/production-orders/{id}": ({ params }) => ({
      body: runDetail(runOf(params)),
    }),
    // Refused as the API refuses it: a run not planned, a place with
    // places inside it (ADR-024), a source short of a component. Each
    // line moved from its source to the run's place, earliest expiry first.
    "POST /v1/production-orders/{id}/release": ({ params, body }) => {
      const run = runOf(params);
      if (run.status !== "draft") {
        return refused(
          `A ${run.status} run cannot be released — it must be draft`,
        );
      }
      const sources = [
        body.sourceLocationId,
        ...(body.overrides ?? []).map((o) => o.sourceLocationId),
      ];
      for (const placeId of [run.locationId, ...sources]) {
        if (state.places.some((p) => p.parentId === placeId)) {
          const { name } = state.places.find((p) => p.id === placeId);
          return refused(
            `${name} contains other locations. Stock belongs in one of them.`,
          );
        }
      }
      const bom = state.boms.find((b) => b.id === run.bomId);
      const lines = bom.lines.map((line) => ({
        variantId: line.componentVariantId,
        quantity:
          (Number(line.quantity) * run.planned) / Number(bom.outputQuantity),
        from:
          body.overrides?.find(
            (o) => o.componentVariantId === line.componentVariantId,
          )?.sourceLocationId ?? body.sourceLocationId,
      }));
      const piles = (line) =>
        state.stock
          .filter(
            (p) =>
              p.variantId === line.variantId &&
              p.locationId === line.from &&
              p.quantity > 0,
          )
          .sort((a, b) =>
            (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999"),
          );
      for (const line of lines) {
        const held = piles(line).reduce((sum, p) => sum + p.quantity, 0);
        if (held < line.quantity) {
          const { sku } = state.variants.find((v) => v.id === line.variantId);
          return refused(`Not enough ${sku} at that location.`);
        }
      }
      for (const line of lines) {
        let left = line.quantity;
        for (const pile of piles(line)) {
          const take = Math.min(left, pile.quantity);
          if (take === 0) break;
          pile.quantity -= take;
          left -= take;
          const moved = {
            variantId: line.variantId,
            locationId: run.locationId,
            lot: pile.lot,
            expiresAt: pile.expiresAt,
            quantity: take,
          };
          state.stock.push(moved);
          run.issued.push({ ...moved, from: line.from });
        }
      }
      run.status = "released";
      run.released = body;
      return {
        body: {
          lines: lines.map((line) => ({
            componentVariantId: line.variantId,
            quantityPlanned: four(line.quantity),
            sourceLocationId: line.from,
          })),
        },
      };
    },
    // A new batch's day is refused later than the run's earliest lot.
    "POST /v1/production-orders/{id}/output": ({ params, body }) => {
      const run = runOf(params);
      if (run.status !== "released") {
        return refused(
          `A ${run.status} run cannot be credited with output — it must be released`,
        );
      }
      const latest = runExpiry(run);
      if (body.lot && latest && !(body.lot.expiresAt <= latest.expiresBy)) {
        return {
          status: 400,
          body: {
            message: `Lot ${latest.code} expires on ${latest.expiresBy}, so a batch made from it can’t expire later.`,
          },
        };
      }
      run.produced += Number(body.quantity);
      run.outputs.push(body);
      state.stock.push({
        variantId: run.outputVariantId,
        locationId: run.locationId,
        lot: body.lot?.code ?? null,
        expiresAt: body.lot?.expiresAt ?? null,
        quantity: Number(body.quantity),
      });
      return { status: 201, body: { movement: { id: id("movement") } } };
    },
    "POST /v1/production-orders/{id}/close": ({ params, body }) => {
      const run = runOf(params);
      if (run.status !== "released") {
        return refused(
          `A ${run.status} run cannot be closed — it must be released`,
        );
      }
      run.status = "completed";
      run.closed = body;
      return { body: { variances: [], outputVariance: null } };
    },
    // Newest first, as the API lists them.
    "GET /v1/return-authorizations": ({ query }) => ({
      body: {
        entries: state.rmas
          .filter((rma) => rma.orderId === query.orderId)
          .map((rma) => ({
            id: rma.id,
            number: rma.number,
            status: rma.status,
            reason: rma.reason,
          }))
          .reverse(),
        nextCursor: null,
      },
    }),
    "GET /v1/return-authorizations/{id}": ({ params }) => ({
      body: { returnAuthorization: rmaDetail(rmaOf(params)) },
    }),
    // Refused as the API refuses it: more than the customer holds.
    "POST /v1/return-authorizations": ({ body }) => {
      const order = state.orders.find((o) => o.id === body.orderId);
      for (const sent of body.lines) {
        const line = order.lines.find((l) => l.id === sent.lineId);
        if (Number(sent.quantity) > line.fulfilled - returnedOf(order, line)) {
          return refused("More than the customer holds.");
        }
      }
      const rma = {
        id: id("rma"),
        number: `RMA-${state.rmas.length + 1}`,
        status: "open",
        orderId: order.id,
        reason: body.reason,
        expectsGoods: body.expectsGoods ?? true,
        lines: body.lines.map((sent) => ({
          id: id("rma-line"),
          orderLineId: sent.lineId,
          quantity: Number(sent.quantity),
          resolution: sent.resolution,
          received: 0,
        })),
      };
      state.rmas.push(rma);
      return { status: 201, body: { returnAuthorization: rmaDetail(rma) } };
    },
    // The lot each tracked line shipped, the stand-in keeping one: its
    // item's earliest.
    "GET /v1/orders/{id}/returns/returnable": ({ params }) => {
      const order = orderOf(params);
      return {
        body: order.lines.map((line) => {
          const variant = state.variants.find((v) => v.id === line.variantId);
          const [lot] = state.stock
            .filter((p) => p.variantId === line.variantId && p.lot)
            .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
          return {
            lineId: line.id,
            sku: line.sku,
            tracksLots: variant.tracksLots,
            quantityFulfilled: four(line.fulfilled),
            quantityReturned: four(returnedOf(order, line)),
            lots: variant.tracksLots
              ? [
                  {
                    lotId: `lot-${lot.lot}`,
                    code: lot.lot,
                    expiresAt: lot.expiresAt,
                    shipped: four(line.fulfilled),
                    returned: four(returnedOf(order, line)),
                  },
                ]
              : [],
          };
        }),
      };
    },
    // Refused as the API refuses it: a tracked line by its quantity, or
    // more than was shipped less returned.
    "POST /v1/orders/{id}/returns": ({ params, body }) => {
      const order = orderOf(params);
      const rma = state.rmas.find((r) => r.id === body.returnAuthorizationId);
      const back = [];
      for (const sent of body.lines) {
        const line = order.lines.find((l) => l.id === sent.lineId);
        const variant = state.variants.find((v) => v.id === line.variantId);
        if (variant.tracksLots && !sent.lots) {
          return {
            status: 400,
            body: {
              message: `${line.sku} is tracked by lot: send the lots that came back, not a quantity`,
            },
          };
        }
        const quantity = sent.lots
          ? sent.lots.reduce((sum, lot) => sum + Number(lot.quantity), 0)
          : Number(sent.quantity);
        if (quantity > line.fulfilled - returnedOf(order, line)) {
          return refused("More than was shipped less returned.");
        }
        back.push({ line, variant, quantity, lots: sent.lots });
      }
      const orderReturn = {
        id: id("return"),
        toLocationId: body.toLocationId,
        returnAuthorizationId: rma?.id ?? null,
        lines: back.map(({ line, quantity }) => ({
          lineId: line.id,
          quantity,
        })),
      };
      order.returns.push(orderReturn);
      for (const { line, quantity, lots } of back) {
        const authorized = rma?.lines.find((l) => l.orderLineId === line.id);
        if (authorized) authorized.received += quantity;
        for (const lot of lots ?? [{ quantity }]) {
          state.stock.push({
            variantId: line.variantId,
            locationId: body.toLocationId,
            lot: lot.lotId?.replace(/^lot-/, "") ?? null,
            expiresAt: null,
            quantity: Number(lot.quantity),
          });
        }
      }
      return {
        status: 201,
        body: {
          orderReturn: { id: orderReturn.id, toLocationId: body.toLocationId },
        },
      };
    },
    "GET /v1/supplier-returns": ({ query }) => ({
      body: {
        entries: state.supplierReturns
          .filter((r) =>
            [r.number, r.supplierReturnNumber ?? ""].some((n) =>
              n.includes(query.search ?? ""),
            ),
          )
          .map(supplierReturnOf)
          .reverse(),
        nextCursor: null,
        counts: null,
      },
    }),
    "GET /v1/supplier-returns/returnable/{orderId}": ({ params }) => {
      const order = state.orders.find((o) => o.id === params.orderId);
      return {
        body: {
          purchase: {
            orderId: order.id,
            lines: order.lines.map((line) => {
              const variant = state.variants.find(
                (v) => v.id === line.variantId,
              );
              const going = onReturns(order, line.variantId);
              return {
                orderLineId: line.id,
                variantId: line.variantId,
                sku: line.sku,
                tracksLots: variant.tracksLots,
                received: four(line.fulfilled),
                onReturns: four(going),
                canStillGo: four(line.fulfilled - going),
                lots: order.receipts
                  .filter((r) => r.currentSku === line.sku && r.lotCode)
                  .map((r) => ({
                    lotId: `lot-${r.lotCode}`,
                    code: r.lotCode,
                    expiresAt: r.lotExpiresAt,
                    came: r.received,
                    canStillGo: r.received,
                  })),
              };
            }),
          },
        },
      };
    },
    // Refused as the API refuses it: more of a line than the purchase
    // received, less what other returns hold.
    "POST /v1/supplier-returns": ({ body }) => {
      const order = state.orders.find((o) => o.id === body.orderId);
      for (const sent of body.lines) {
        const line = order.lines.find((l) => l.variantId === sent.variantId);
        const quantity = sent.lots
          ? sent.lots.reduce((sum, lot) => sum + Number(lot.quantity), 0)
          : Number(sent.quantity);
        if (quantity > line.fulfilled - onReturns(order, sent.variantId)) {
          return refused(
            "More than the purchase received, less other returns.",
          );
        }
      }
      const held = {
        id: id("supplier-return"),
        number: `SR-${state.supplierReturns.length + 1}`,
        status: "open",
        orderId: order.id,
        partnerId: order.partnerId,
        supplierReturnNumber: body.supplierReturnNumber ?? null,
        lines: body.lines.map((sent) => ({
          id: id("supplier-return-line"),
          variantId: sent.variantId,
          quantity: sent.lots
            ? sent.lots.reduce((sum, lot) => sum + Number(lot.quantity), 0)
            : Number(sent.quantity),
          reason: sent.reason,
          answerWanted: sent.answerWanted,
        })),
        shippedFrom: [],
      };
      state.supplierReturns.push(held);
      return { status: 201, body: { supplierReturn: supplierReturnOf(held) } };
    },
    // Refused as the API refuses it: a return not open. The goods leave
    // as the server proposes: places not available first, then the fullest.
    "POST /v1/supplier-returns/{id}/ship-back": ({ params }) => {
      const held = state.supplierReturns.find((r) => r.id === params.id);
      if (held.status !== "open") {
        return refused("Only an open return is shipped back.");
      }
      for (const line of held.lines) {
        let left = line.quantity;
        const piles = state.stock
          .filter(
            (p) =>
              p.variantId === line.variantId &&
              p.quantity > 0 &&
              state.places.some((place) => place.id === p.locationId),
          )
          .sort(
            (a, b) =>
              placeAvailable(a.locationId) - placeAvailable(b.locationId) ||
              b.quantity - a.quantity,
          );
        for (const pile of piles) {
          const take = Math.min(left, pile.quantity);
          pile.quantity -= take;
          left -= take;
          held.shippedFrom.push({
            locationId: pile.locationId,
            quantity: take,
          });
          if (left === 0) break;
        }
      }
      held.status = "sent";
      return { body: { supplierReturn: supplierReturnOf(held) } };
    },
    // Newest first, as the API lists them; found by number or reference.
    "GET /v1/lent-records": ({ query }) => ({
      body: {
        entries: state.lent
          .filter(
            (r) =>
              r.kind === (query.kind ?? r.kind) &&
              [r.number, r.theirReference ?? ""].some((n) =>
                n.includes(query.search ?? ""),
              ),
          )
          .map((r) => ({
            id: r.id,
            number: r.number,
            kind: r.kind,
            status: r.status,
          }))
          .reverse(),
        nextCursor: null,
        counts: null,
      },
    }),
    "GET /v1/lent-records/{id}": ({ params }) => ({
      body: { lentRecord: lentDetail(lentOf(params)) },
    }),
    // Refused as the API refuses it: a day already past (assertNotPast).
    "POST /v1/lent-records": ({ body }) => {
      if (body.expectedBack < TODAY) {
        return {
          status: 400,
          body: { message: "Choose today or a later day." },
        };
      }
      const record = {
        id: id("lent"),
        number: `${body.kind === "consignment" ? "CSG" : "LN"}-${state.lent.length + 1}`,
        kind: body.kind ?? "loan",
        status: "to_hand_over",
        partnerId: body.partnerId,
        purpose: body.purpose ?? null,
        expectedBack: body.expectedBack,
        theirReference: body.theirReference ?? null,
        lines: body.lines.map((line) => ({
          id: id("lent-line"),
          variantId: line.variantId,
          sku: state.variants.find((v) => v.id === line.variantId).sku,
          quantity: Number(line.quantity),
          sold: 0,
        })),
        fromLocationId: null,
        handedOver: [],
        sales: [],
      };
      state.lent.push(record);
      return { status: 201, body: { lentRecord: lentDetail(record) } };
    },
    // Refused as the API refuses it: a record not to hand over, or a
    // place short. Each line from the place given and the places inside
    // it marked available, earliest expiry first, to the holder's place.
    "POST /v1/lent-records/{id}/hand-over": ({ params, body }) => {
      const record = lentOf(params);
      if (record.status !== "to_hand_over") {
        return refused(`${record.number} is not to hand over.`);
      }
      const within = new Set([body.fromLocationId]);
      for (let grew = true; grew;) {
        grew = false;
        for (const place of state.places) {
          if (
            within.has(place.parentId) &&
            !within.has(place.id) &&
            place.isAvailable
          ) {
            within.add(place.id);
            grew = true;
          }
        }
      }
      const piles = (line) =>
        state.stock
          .filter(
            (p) =>
              p.variantId === line.variantId &&
              within.has(p.locationId) &&
              p.quantity > 0,
          )
          .sort((a, b) =>
            (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999"),
          );
      for (const line of record.lines) {
        const held = piles(line).reduce((sum, p) => sum + p.quantity, 0);
        if (held < line.quantity) {
          return refused(`Not enough ${line.sku} at that place.`);
        }
      }
      for (const line of record.lines) {
        let left = line.quantity;
        for (const pile of piles(line)) {
          const take = Math.min(left, pile.quantity);
          pile.quantity -= take;
          left -= take;
          const moved = {
            variantId: line.variantId,
            locationId: `with-${record.partnerId}`,
            lot: pile.lot,
            expiresAt: pile.expiresAt,
            quantity: take,
          };
          state.stock.push(moved);
          record.handedOver.push({ ...moved, from: pile.locationId });
          if (left === 0) break;
        }
      }
      record.status = "lent";
      record.fromLocationId = body.fromLocationId;
      return { status: 204 };
    },
    // Refused as the API refuses it: a record not lent, a day not yet
    // come, no price or currency, more than is still with the store.
    "POST /v1/lent-records/{id}/report-sold": ({ params, body }) => {
      const record = lentOf(params);
      if (record.status !== "lent") {
        return refused(`${record.number} is not on consignment.`);
      }
      if (body.soldThrough > TODAY) {
        return { status: 400, body: { message: "Today or an earlier day." } };
      }
      for (const sent of body.lines) {
        const line = record.lines.find((l) => l.id === sent.lineId);
        if (sent.unitPrice == null || sent.currency == null) {
          return {
            status: 400,
            body: { message: `Give ${line.sku} a price.` },
          };
        }
        if (Number(sent.quantity) > line.quantity - line.sold) {
          return refused(`More ${line.sku} than is still with the store.`);
        }
      }
      for (const sent of body.lines) {
        record.lines.find((l) => l.id === sent.lineId).sold += Number(
          sent.quantity,
        );
      }
      const sale = {
        orderId: id("order"),
        reportNumber: body.reportNumber ?? null,
        soldThrough: body.soldThrough,
        lines: body.lines,
        invoice: { id: id("invoice"), number: null, status: "draft" },
        voidedAt: null,
      };
      record.sales.push(sale);
      return {
        status: 201,
        body: {
          reportedSale: {
            orderId: sale.orderId,
            invoiceId: sale.invoice.id,
            recordClosed: false,
          },
        },
      };
    },
    // Newest first, as the API lists them; found by number or reference.
    "GET /v1/borrowed-records": ({ query }) => ({
      body: {
        entries: state.borrowed
          .filter((r) =>
            [r.number, r.theirReference ?? ""].some((n) =>
              n.includes(query.search ?? ""),
            ),
          )
          .map((r) => ({ id: r.id, number: r.number, status: r.status }))
          .reverse(),
        nextCursor: null,
        counts: null,
      },
    }),
    "GET /v1/borrowed-records/{id}": ({ params }) => ({
      body: {
        borrowedRecord: state.borrowed.find((r) => r.id === params.id),
      },
    }),
    // Refused as the API refuses it: a day already past (assertNotPast).
    "POST /v1/borrowed-records": ({ body }) => {
      if (body.giveBackBy < TODAY) {
        return {
          status: 400,
          body: { message: "Choose today or a later day." },
        };
      }
      const record = {
        id: id("borrowed"),
        number: `BR-${state.borrowed.length + 1}`,
        status: "borrowed",
        partnerId: body.partnerId,
        purpose: body.purpose,
        giveBackBy: body.giveBackBy,
        theirReference: body.theirReference ?? null,
        lines: body.lines.map((line) => ({
          id: id("borrowed-line"),
          variantId: line.variantId ?? null,
          description: line.description ?? null,
          quantity: line.quantity,
          locationId: line.locationId,
        })),
      };
      state.borrowed.push(record);
      return { status: 201, body: { borrowedRecord: record } };
    },
  };

  const calls = new Map();
  const routes = Object.fromEntries(
    Object.entries(handlers).map(([route, handle]) => [
      route,
      (request) => {
        const call = (calls.get(route) ?? 0) + 1;
        calls.set(route, call);
        if (refuse[route]?.includes(call)) {
          return refused(`Refused as the test asks, ${route}'s call ${call}.`);
        }
        const answer = handle(request);
        if (lose[route]?.includes(call)) {
          return { status: 504, body: { message: "Gateway timeout." } };
        }
        return drop[route]?.includes(call) ? { drop: true } : answer;
      },
    ]),
  );
  const order = (reference) =>
    state.orders.find((o) => o.reference === reference);
  return {
    state,
    routes,
    order,
    /** The invoices of the sale holding the reference. */
    invoices: (reference) =>
      state.invoices.filter((i) => i.orderId === order(reference)?.id),
  };
}

/** A data file of this set, in a temporary folder. */
function setFile(t, set) {
  const root = folder(t, "demo-load");
  write(root, "set.json", `${JSON.stringify(set, null, 2)}\n`);
  return path.join(root, "set.json");
}

/** The script against the stand-in with a set, its own writes doing the work. */
const loadSet = (t, api, file, args = [], options = {}) =>
  load(t, api, ["--data", file, ...args], { ...options, fill: null });

/** The places, #925's items, the wider set's and the partners, in the order a first run makes them. */
const PLACE_WRITES = [
  ...Array(5).fill("POST /v1/locations"),
  "PATCH /v1/locations/{id}",
];
// MAIN/PROD, where every run is made.
const PROD = "POST /v1/locations";
const ITEMS_925 = Array(5).fill("POST /v1/products");
// The powder, the bottles, the tablets and the kit (W5, W6).
const MADE_ITEMS = Array(4).fill("POST /v1/products");
const PARTNERS = Array(4).fill("POST /v1/partners");
// DEMO-CUS-3, the store goods are consigned to (W12).
const STORE = "POST /v1/partners";

/** The purchases of #925's set, in the order a first run makes them. */
const PURCHASES_925 = [
  // DEMO-P1 and DEMO-P2: made, confirmed, received by each planned lot, closed.
  "POST /v1/orders",
  "PATCH /v1/orders/{id}",
  ...Array(3).fill("POST /v1/orders/{id}/lines/{lineId}/receipts"),
  "PATCH /v1/orders/{id}",
  "POST /v1/orders",
  "PATCH /v1/orders/{id}",
  ...Array(2).fill("POST /v1/orders/{id}/lines/{lineId}/receipts"),
  "PATCH /v1/orders/{id}",
  // DEMO-P3: made and confirmed.
  "POST /v1/orders",
  "PATCH /v1/orders/{id}",
];

/** DEMO-P4, the powder and the bottles: made, confirmed, received, closed (W5). */
const P4 = [
  "POST /v1/orders",
  "PATCH /v1/orders/{id}",
  ...Array(2).fill("POST /v1/orders/{id}/lines/{lineId}/receipts"),
  "PATCH /v1/orders/{id}",
];

/** The sales' writes, in the order a first run makes them. */
const SALES = [
  // DEMO-S1 and DEMO-S2: made, confirmed, a pick list printed, shipped by it, closed.
  ...["S1", "S2"].flatMap(() => [
    "POST /v1/orders",
    "PATCH /v1/orders/{id}",
    "POST /v1/orders/{id}/pick-lists",
    "POST /v1/orders/{id}/shipments",
    "PATCH /v1/orders/{id}",
  ]),
  // DEMO-S3 made and confirmed; DEMO-S4 made, a draft.
  "POST /v1/orders",
  "PATCH /v1/orders/{id}",
  "POST /v1/orders",
];

/** The writes, in order, of a first run of #925's set into an empty organization. */
const FIRST_RUN_925 = [
  "PATCH /v1/organization",
  ...PLACE_WRITES,
  ...ITEMS_925,
  ...PARTNERS,
  "POST /v1/stock/movements",
  "POST /v1/stock/reorder-points/{variantId}",
  ...PURCHASES_925,
  ...SALES,
];

/** The writes of the wider set's papers, invoices and cost (W2, W3, W4), in the order they come. */
const PAPERS = [
  "PUT /v1/organization/address",
  "PATCH /v1/organization",
  "POST /v1/tax-codes",
];
const BILLING_ADDRESSES = Array(3).fill(
  "POST /v1/partners/{partnerId}/addresses",
);
const COST = "PUT /v1/costs/valuations/{id}";
const INVOICES = [
  // DEMO-S1's made with the tax code and issued; DEMO-S2's made, a draft.
  "POST /v1/invoices",
  "POST /v1/invoices/{id}/issue",
  "POST /v1/invoices",
];

/** The licence, then each recipe made and promoted: the tablets', the kit's (W5 to W7). */
const LICENCE_AND_RECIPES = [
  "POST /v1/product-licences",
  "POST /v1/boms",
  "POST /v1/boms/{id}/promote",
  "POST /v1/boms",
  "POST /v1/boms/{id}/promote",
];

/** The runs, each made and released; the first two's output recorded, then closed (W5, W6). */
const RUNS = [
  ...["DEMO-R1", "DEMO-R2"].flatMap(() => [
    "POST /v1/production-orders",
    "POST /v1/production-orders/{id}/release",
    "POST /v1/production-orders/{id}/output",
    "POST /v1/production-orders/{id}/close",
  ]),
  // DEMO-R3, left in progress.
  "POST /v1/production-orders",
  "POST /v1/production-orders/{id}/release",
];

/** The returns, then the goods with others, in the order a first run makes them (W8 to W12). */
const WITH_OTHERS = [
  // DEMO-S2's return authorized, its goods received into MAIN/RTN.
  "POST /v1/return-authorizations",
  "POST /v1/orders/{id}/returns",
  // DEMO-SR1 raised on DEMO-P2 and shipped back.
  "POST /v1/supplier-returns",
  "POST /v1/supplier-returns/{id}/ship-back",
  // DEMO-L1 and DEMO-L2, each raised and handed over.
  ...["DEMO-L1", "DEMO-L2"].flatMap(() => [
    "POST /v1/lent-records",
    "POST /v1/lent-records/{id}/hand-over",
  ]),
  // DEMO-B1 recorded.
  "POST /v1/borrowed-records",
  // DEMO-C1 raised, handed over, then its store's report DEMO-C1-1.
  "POST /v1/lent-records",
  "POST /v1/lent-records/{id}/hand-over",
  "POST /v1/lent-records/{id}/report-sold",
];

/** MAIN/A-01 counted and submitted, its two lots (ADR-101, R13). */
const COUNT = [
  "POST /v1/count-sheets",
  "PUT /v1/count-sheets/{id}/lines/{lineId}/count",
  "PUT /v1/count-sheets/{id}/lines/{lineId}/count",
  "POST /v1/count-sheets/{id}/finish-counting",
  "POST /v1/count-sheets/{id}/submit",
];

/** The writes, in order, of a first run of the whole set into an empty organization. */
const FIRST_RUN = [
  "PATCH /v1/organization",
  ...PAPERS,
  ...PLACE_WRITES,
  PROD,
  ...ITEMS_925,
  ...MADE_ITEMS,
  ...PARTNERS,
  STORE,
  ...BILLING_ADDRESSES,
  "POST /v1/stock/movements",
  COST,
  "POST /v1/stock/reorder-points/{variantId}",
  ...PURCHASES_925,
  ...P4,
  ...SALES,
  ...INVOICES,
  ...LICENCE_AND_RECIPES,
  ...RUNS,
  ...WITH_OTHERS,
  ...COUNT,
];

/** The kinds the wider set adds to the run's counts. */
const WIDER_KINDS = [
  "registered address",
  "tax number",
  "tax code",
  "billing address",
  "cost",
  "invoice",
  "issue",
  "licence",
  "recipe",
  "promotion",
  "run",
  "release",
  "output",
  "run close",
  "customer return",
  "return received",
  "supplier return",
  "ship back",
  "loan",
  "hand-over",
  "borrowed",
  "consignment",
  "report sold",
  "count sheet",
  "count",
  "finish counting",
  "submit count",
];

/** A row's lines, as "2 FO-90 1 BOX-S". */
const linesOf = (row) =>
  row.lines.map((line) => `${line.quantity} ${line.item}`).join(" ");

/** The items the wider set adds for what is made (W5, W6). */
const MADE_CODES = ["ZN-PWD", "BOTTLE-M", "ZN-100", "KIT-3"];

/** #925's own file, at 4cf2e781, read as JSON and written again: its SHA-256. */
const SET_925_SHA256 =
  "d1dba59b6054980e1cc46ed8e4a78142d0a568c73486c79ae0d256c6d635907d";

/**
 * The set of #925 (W1, W14), kept as this set with what the wider set
 * added taken out. Its hash is that of #925's own file, so #925's rows
 * are as they were, and what is taken out is the wider set's alone: a
 * step that adds to the set takes its own additions out here too.
 */
function set925() {
  const set = JSON.parse(readFileSync(SET, "utf8"));
  delete set.registeredAddress;
  delete set.taxNumber;
  delete set.taxCodes;
  delete set.invoices;
  delete set.licences;
  delete set.recipes;
  delete set.runs;
  delete set.customerReturns;
  delete set.supplierReturns;
  delete set.loans;
  delete set.borrowed;
  delete set.consignments;
  delete set.countSheets;
  set.places = set.places.filter((place) => place.code !== "PROD");
  set.partners = set.partners.filter((p) => p.code !== "DEMO-CUS-3");
  for (const partner of set.partners) delete partner.billingAddress;
  for (const row of set.openingStock) delete row.cost;
  set.items = set.items.filter((item) => !MADE_CODES.includes(item.code));
  set.purchases = set.purchases.filter((p) => p.reference !== "DEMO-P4");
  return set;
}

test("the set itself is right: the papers, places, nine items, five partners, stock, four purchases, four sales, two invoices, a licence, two recipes, three runs, two returns, two loans, a borrowed record, a consignment and a count sheet", () => {
  const set = JSON.parse(readFileSync(SET, "utf8"));
  assert.deepEqual(setWrong(set), []);

  // Made-up, and plainly so (W2).
  assert.equal(set.registeredAddress.line1, "1 Demo Street");
  assert.match(set.taxNumber, /DEMO/);
  assert.deepEqual(set.taxCodes, [
    { name: "GST 5% (demo)", taxes: [{ name: "GST", rate: "5" }] },
  ]);
  const streets = set.partners
    .filter((partner) => partner.customer)
    .map((partner) => partner.billingAddress.line1);
  for (const street of streets) assert.match(street, /^\d+ Demo Street$/);
  // Each a number of its own.
  assert.equal(
    new Set([set.registeredAddress.line1, ...streets]).size,
    streets.length + 1,
  );
  assert.deepEqual(
    set.invoices.map((i) => `${i.sale} ${i.status} ${i.taxCode ?? "-"}`),
    ["DEMO-S1 issued GST 5% (demo)", "DEMO-S2 draft -"],
  );
  // A raw material and packaging, the product made from them, and a kit
  // of three of #925's products in a box, each made tracked by lot (W5, W6).
  assert.deepEqual(
    set.items.map((item) => `${item.code} ${item.type} ${!!item.lots}`),
    [
      "VC-60 good true",
      "FO-90 good true",
      "MAG-120 good true",
      "BOX-S packaging false",
      "GLOVE-M supply false",
      "ZN-PWD material true",
      "BOTTLE-M packaging false",
      "ZN-100 good true",
      "KIT-3 good true",
    ],
  );
  // The licence, made-up and plainly so, expiring within Home's notice (W7).
  assert.deepEqual(set.licences, [
    {
      number: "DEMO-NPN-0001",
      authority: "Demo Licensing Authority",
      expiresInDays: 30,
    },
  ]);
  assert.deepEqual(
    set.recipes.map(
      (r) =>
        `${r.item} ${r.licence ?? "-"}: ${r.lines.map((l) => l.item).join(" ")}`,
    ),
    [
      "ZN-100 DEMO-NPN-0001: ZN-PWD BOTTLE-M",
      "KIT-3 -: VC-60 FO-90 MAG-120 BOX-S",
    ],
  );
  // Every run made at MAIN/PROD, a place with nothing inside it (M1b):
  // the tablets twice, one left in progress, and ten kits (W5, W6).
  assert.deepEqual(set.places.at(-1), {
    code: "PROD",
    name: "Production area",
    type: "zone",
    in: "MAIN",
  });
  assert.ok(!set.places.some((place) => place.in === "MAIN/PROD"));
  assert.deepEqual(
    set.runs.map(
      (r) =>
        `${r.reference} ${r.quantity} ${r.item} at ${r.at} ${r.status} ${r.lot ?? "-"}`,
    ),
    [
      "DEMO-R1 100 ZN-100 at MAIN/PROD closed ZN100-A",
      "DEMO-R2 10 KIT-3 at MAIN/PROD closed KIT3-A",
      "DEMO-R3 100 ZN-100 at MAIN/PROD released -",
    ],
  );
  // Each component picked from the shelf the set receives it on, nothing
  // moved first; the release's one source the shelf most lines are on.
  const shelf = new Map(
    set.purchases
      .flatMap((order) => order.lines)
      .flatMap((line) => (line.receive ?? []).map((r) => [line.item, r.place])),
  );
  for (const run of set.runs) {
    const recipe = set.recipes.find((r) => r.item === run.item);
    const from = recipe.lines.map(
      (line) =>
        run.overrides?.find((o) => o.item === line.item)?.from ?? run.from,
    );
    assert.deepEqual(
      from,
      recipe.lines.map((line) => shelf.get(line.item)),
      run.reference,
    );
    const most = Math.max(
      ...from.map((place) => from.filter((each) => each === place).length),
    );
    assert.equal(
      from.filter((place) => place === run.from).length,
      most,
      run.reference,
    );
  }
  // A customer's return on DEMO-S2 into the bin not for picking, and ten
  // damaged boxes back to DEMO-P2's supplier (W8, W9).
  assert.deepEqual(
    set.customerReturns.map(
      (r) => `${r.sale} ${linesOf(r)} ${r.lines[0].resolution} to ${r.to}`,
    ),
    ["DEMO-S2 2 FO-90 credit to MAIN/RTN"],
  );
  assert.deepEqual(
    set.supplierReturns.map(
      (r) =>
        `${r.number} ${r.purchase} ${linesOf(r)} ${r.lines[0].reason} ${r.lines[0].answerWanted}`,
    ),
    ["DEMO-SR1 DEMO-P2 10 BOX-S damaged credit"],
  );
  // Two loans from MAIN, one due in 14 days, one on the run's day; one
  // label printer borrowed in words, kept at a shelf; twelve VC-60 at a
  // store, four reported sold (W10 to W12).
  assert.deepEqual(
    set.loans.map(
      (r) =>
        `${r.reference} ${r.partner} ${r.purpose} ${r.backInDays} ${r.from} ${linesOf(r)}`,
    ),
    [
      "DEMO-L1 DEMO-CUS-2 show 14 MAIN 6 MAG-120",
      "DEMO-L2 DEMO-CUS-1 try_or_use 0 MAIN 2 VC-60",
    ],
  );
  assert.deepEqual(
    set.borrowed.map(
      (r) =>
        `${r.reference} ${r.partner} ${r.backInDays} ${r.lines.map((l) => `${l.quantity} ${l.description} at ${l.place}`)}`,
    ),
    ["DEMO-B1 DEMO-SUP-2 7 1 Label printer at MAIN/A-01"],
  );
  assert.deepEqual(
    set.consignments.map(
      (r) =>
        `${r.reference} ${r.partner} ${r.from} ${linesOf(r)}: ${r.reports.map((report) => `${report.number} ${linesOf(report)} at ${report.lines[0].price}`)}`,
    ),
    ["DEMO-C1 DEMO-CUS-3 MAIN 12 VC-60: DEMO-C1-1 4 VC-60 at 11.00"],
  );
  assert.ok(set.consignments[0].reportInDays > 0);
  // A shelf of the set, one lot as the set's writes leave it and one two
  // short (ADR-101, R13).
  assert.deepEqual(
    set.countSheets.map(
      (r) => `${r.place}: ${r.lines.map((l) => `${l.lot} ${l.counted}`)}`,
    ),
    ["MAIN/A-01: VC60-A 12,VC60-B 58"],
  );
  assert.equal(set.partners.length, 5);
  for (const partner of set.partners) {
    assert.match(partner.name, / \(demo\)$/);
    assert.match(partner.code, /^DEMO-/);
  }
  assert.deepEqual(
    [...set.purchases, ...set.sales].map((o) => `${o.reference} ${o.status}`),
    [
      "DEMO-P1 closed",
      "DEMO-P2 closed",
      "DEMO-P3 confirmed",
      "DEMO-P4 closed",
      "DEMO-S1 closed",
      "DEMO-S2 closed",
      "DEMO-S3 confirmed",
      "DEMO-S4 draft",
    ],
  );
});

test("a dry run of the set lists every write in order, a step of an order each, and sends none", async (t) => {
  const app = fakeApp();
  const api = await standIn(t, app.routes);
  const dry = await loadSet(t, api, SET);

  assert.equal(dry.last, "DONE", dry.errors);
  assert.deepEqual(api.writes(), []);
  const would = dry.output
    .split("\n")
    .filter((line) => line.startsWith("Would make "));
  assert.equal(would.length, FIRST_RUN.length);
  for (const line of [
    "Would make base currency CAD",
    "Would make registered address 1 Demo Street, Vancouver",
    "Would make tax number DEMO 000000000 RT0001",
    "Would make tax code GST 5% (demo)",
    "Would make billing address DEMO-CUS-1, 12 Demo Street, Vancouver",
    "Would make cost GLOVE-M, 8 at MAIN/A-03, 9.50 CAD a unit",
    "Would make invoice DEMO-S1",
    `Would make issue DEMO-S1's invoice on ${TODAY}`,
    "Would make invoice DEMO-S2",
    "Would make place MAIN/A-01",
    "Would make place not for picking MAIN/RTN",
    "Would make item VC-60, Vitamin C 500 mg, 60 tablets",
    "Would make partner DEMO-SUP-1, Northern Botanicals (demo)",
    "Would make opening stock GLOVE-M, 8 at MAIN/A-03",
    "Would make reorder point GLOVE-M at 10",
    "Would make receipt DEMO-P1 FO-90 lot FO90-A, 48 at MAIN/A-02",
    "Would make close DEMO-P1",
    "Would make pick list DEMO-S1 from MAIN",
    "Would make shipment DEMO-S1 from MAIN",
    "Would make sale DEMO-S4",
    "Would make item ZN-PWD, Zinc powder",
    "Would make receipt DEMO-P4 ZN-PWD lot ZNPWD-A, 10 at MAIN/A-03",
    "Would make close DEMO-P4",
    "Would make licence DEMO-NPN-0001, Demo Licensing Authority, expiring 2027-02-14",
    "Would make recipe ZN-100, under DEMO-NPN-0001",
    "Would make promotion ZN-100's recipe",
    "Would make recipe KIT-3",
    "Would make promotion KIT-3's recipe",
    "Would make place MAIN/PROD",
    "Would make run DEMO-R1, 100 ZN-100 at MAIN/PROD",
    "Would make release DEMO-R1 from MAIN/A-03",
    "Would make output DEMO-R1, 100 into lot ZN100-A",
    "Would make run close DEMO-R1",
    "Would make release DEMO-R2 from MAIN/A-02, VC-60 from MAIN/A-01, BOX-S from MAIN/A-03",
    "Would make output DEMO-R2, 10 into lot KIT3-A",
    "Would make run DEMO-R3, 100 ZN-100 at MAIN/PROD",
    "Would make partner DEMO-CUS-3, Corner Wellness Store (demo)",
    "Would make billing address DEMO-CUS-3, 56 Demo Street, Vancouver",
    "Would make customer return DEMO-S2, 2 FO-90",
    "Would make return received DEMO-S2 into MAIN/RTN",
    "Would make supplier return DEMO-SR1 on DEMO-P2, 10 BOX-S",
    "Would make ship back DEMO-SR1",
    "Would make loan DEMO-L1 with DEMO-CUS-2, 6 MAG-120, back 2027-01-29",
    "Would make loan DEMO-L2 with DEMO-CUS-1, 2 VC-60, back 2027-01-15",
    "Would make hand-over DEMO-L2 from MAIN",
    "Would make borrowed DEMO-B1 from DEMO-SUP-2, 1 Label printer at MAIN/A-01, give back by 2027-01-22",
    "Would make consignment DEMO-C1 with DEMO-CUS-3, 12 VC-60, report due 2027-02-14",
    "Would make hand-over DEMO-C1 from MAIN",
    "Would make report sold DEMO-C1 DEMO-C1-1, 4 VC-60 sold through 2027-01-15",
    "Would make count sheet MAIN/A-01",
    "Would make count MAIN/A-01 VC-60 lot VC60-B, 58",
    "Would make finish counting MAIN/A-01",
    "Would make submit count MAIN/A-01",
  ]) {
    assert.ok(would.includes(line), line);
  }
  assert.match(dry.output, /^receipt: 7 to make, 0 passed over$/m);
  assert.match(dry.output, /^release: 3 to make, 0 passed over$/m);
  assert.match(dry.output, /^run close: 2 to make, 0 passed over$/m);
  assert.match(dry.output, /^hand-over: 3 to make, 0 passed over$/m);
  // Nothing of what a dry run would make is read.
  assert.ok(!api.routes().includes("GET /v1/boms"));
});

test("a first run makes everything in the set's order, through the routes the screens use", async (t) => {
  const app = fakeApp();
  const api = await standIn(t, app.routes);
  const first = await loadSet(t, api, SET, ["--yes"]);

  assert.equal(first.last, "DONE", first.errors);
  assert.deepEqual(api.writes(), FIRST_RUN);
  assert.equal(app.state.baseCurrency, "CAD");

  // A site, its three shelves and a bin not for picking, each inside it.
  const main = app.state.places.find((p) => p.code === "MAIN");
  assert.equal(main.parentId, null);
  assert.deepEqual(
    app.state.places.filter((p) => p.parentId === main.id).map((p) => p.code),
    ["A-01", "A-02", "A-03", "RTN", "PROD"],
  );
  assert.equal(
    app.state.places.find((p) => p.code === "RTN").isAvailable,
    false,
  );
  assert.deepEqual(
    app.state.variants.map((v) => `${v.sku} ${v.type} ${v.tracksLots}`),
    [
      "VC-60 good true",
      "FO-90 good true",
      "MAG-120 good true",
      "BOX-S packaging false",
      "GLOVE-M supply false",
      "ZN-PWD material true",
      "BOTTLE-M packaging false",
      "ZN-100 good true",
      "KIT-3 good true",
    ],
  );

  // Opening stock as Receive stock with no order, below its reorder point.
  assert.deepEqual(api.sent("POST /v1/stock/movements"), [
    {
      reason: "receipt",
      reasonDetail: "opening",
      variantId: app.state.variants.find((v) => v.sku === "GLOVE-M").id,
      toLocationId: app.state.places.find((p) => p.code === "A-03").id,
      quantity: "8",
    },
  ]);
  assert.deepEqual(api.sent("POST /v1/stock/reorder-points/{variantId}"), [
    { source: "bought", reorderPoint: "10", rule: "just_enough" },
  ]);

  // Each order by its reference, at the status the set gives it.
  assert.deepEqual(
    app.state.orders.map((o) => `${o.reference} ${o.direction} ${o.status}`),
    [
      "DEMO-P1 purchase fulfilled",
      "DEMO-P2 purchase fulfilled",
      "DEMO-P3 purchase confirmed",
      "DEMO-P4 purchase fulfilled",
      "DEMO-S1 sale fulfilled",
      "DEMO-S2 sale fulfilled",
      "DEMO-S3 sale confirmed",
      "DEMO-S4 sale draft",
    ],
  );
  const p1 = app.order("DEMO-P1");
  assert.equal(p1.expectedAt, "2026-12-25");
  assert.deepEqual(
    p1.lines.map((line) => `${line.sku} ${line.unitPrice} ${line.currency}`),
    ["VC-60 4.20 CAD", "FO-90 6.10 CAD"],
  );
  // Two lots of VC-60, and FO-90's soon: half the organization's 90 days.
  assert.deepEqual(
    p1.receipts.map(
      (r) => `${r.currentSku} ${r.lotCode} ${r.received} ${r.lotExpiresAt}`,
    ),
    [
      "VC-60 VC60-A 60.0000 2027-07-14",
      "VC-60 VC60-B 60.0000 2028-02-19",
      "FO-90 FO90-A 48.0000 2027-03-01",
    ],
  );
  assert.equal(app.order("DEMO-P2").receipts.at(-1).lotCode, null);

  // A sale ships from its site by the pick list printed first, Picked by the person signed in.
  const s1 = app.order("DEMO-S1");
  assert.deepEqual(
    s1.pickLists.map((list) => list.locationId),
    [main.id],
  );
  assert.deepEqual(s1.shipments, [
    {
      id: s1.shipments[0].id,
      fromLocationId: main.id,
      lines: [{ lineId: s1.lines[0].id, quantity: "24.0000" }],
      pickedBy: "Pat Example",
    },
  ]);
  assert.match(
    first.output,
    /^Made receipt DEMO-P1 VC-60 lot VC60-A, 60 at MAIN\/A-01$/m,
  );
  assert.match(first.output, /^purchase: 4 made, 0 passed over$/m);
  assert.match(first.output, /^close: 5 made, 0 passed over$/m);

  // DEMO-P4: the powder in one lot and the bottles, at one shelf (W5).
  assert.deepEqual(
    app
      .order("DEMO-P4")
      .receipts.map(
        (r) =>
          `${r.currentSku} ${r.lotCode} ${r.received} ${r.lotExpiresAt} ${r.toLocationId}`,
      ),
    [
      `ZN-PWD ZNPWD-A 10.0000 2028-07-08 ${app.state.places.find((p) => p.code === "A-03").id}`,
      `BOTTLE-M null 500.0000 null ${app.state.places.find((p) => p.code === "A-03").id}`,
    ],
  );

  // The organization's papers, made-up, and its tax code (W2).
  assert.deepEqual(app.state.address, {
    line1: "1 Demo Street",
    line2: null,
    city: "Vancouver",
    region: "BC",
    postalCode: "V0V 0V0",
    country: "CA",
  });
  assert.equal(app.state.taxNumber, "DEMO 000000000 RT0001");
  assert.deepEqual(api.sent("PATCH /v1/organization"), [
    { baseCurrency: "CAD" },
    { taxRegistrationNumber: "DEMO 000000000 RT0001" },
  ]);
  assert.deepEqual(api.sent("POST /v1/tax-codes"), [
    { name: "GST 5% (demo)", components: [{ name: "GST", rate: "5" }] },
  ]);

  // A billing address of its own on each customer, and on no supplier.
  const codeOf = (partnerId) =>
    app.state.partners.find((p) => p.id === partnerId).code;
  assert.deepEqual(
    app.state.addresses.map(
      (a) => `${codeOf(a.partnerId)} ${a.line1} ${a.isBilling}`,
    ),
    [
      "DEMO-CUS-1 12 Demo Street true",
      "DEMO-CUS-2 34 Demo Street true",
      "DEMO-CUS-3 56 Demo Street true",
    ],
  );

  // The opening stock's cost, in the base currency (W4).
  assert.deepEqual(api.sent(COST), [{ unitPrice: "9.50", currency: "CAD" }]);
  assert.deepEqual(
    app.state.stock.find((pile) => pile.reasonDetail === "opening").cost,
    { unitPrice: "9.50", currency: "CAD" },
  );

  // DEMO-S1's shipment invoiced with the tax code and issued on the run's
  // day; DEMO-S2's a draft (W3).
  assert.deepEqual(api.sent("POST /v1/invoices"), [
    { shipmentId: s1.shipments[0].id, taxCodeId: app.state.taxCodes[0].id },
    { shipmentId: app.order("DEMO-S2").shipments[0].id },
  ]);
  assert.deepEqual(api.sent("POST /v1/invoices/{id}/issue"), [
    { invoiceDate: TODAY },
  ]);
  assert.deepEqual(
    ["DEMO-S1", "DEMO-S2"].map((sale) =>
      app.invoices(sale).map((i) => `${i.status} ${i.invoiceDate}`),
    ),
    [[`issued ${TODAY}`], ["draft null"]],
  );
  assert.match(first.output, /^invoice: 2 made, 0 passed over$/m);
  assert.match(first.output, /^issue: 1 made, 0 passed over$/m);

  // The licence, expiring 30 days after the run's day (W7).
  assert.deepEqual(api.sent("POST /v1/product-licences"), [
    {
      number: "DEMO-NPN-0001",
      authority: "Demo Licensing Authority",
      expiresAt: "2027-02-14",
    },
  ]);
  // Each recipe made with its lines, the tablets' naming the licence, and
  // promoted, so a run can use it (W5, W6, W7).
  const variantOf = (sku) => app.state.variants.find((v) => v.sku === sku).id;
  assert.deepEqual(api.sent("POST /v1/boms"), [
    {
      outputVariantId: variantOf("ZN-100"),
      outputQuantity: "100",
      licenceId: app.state.licences[0].id,
      lines: [
        { componentVariantId: variantOf("ZN-PWD"), quantity: "2.5" },
        { componentVariantId: variantOf("BOTTLE-M"), quantity: "100" },
      ],
    },
    {
      outputVariantId: variantOf("KIT-3"),
      outputQuantity: "1",
      lines: ["VC-60", "FO-90", "MAG-120", "BOX-S"].map((sku) => ({
        componentVariantId: variantOf(sku),
        quantity: "1",
      })),
    },
  ]);
  assert.deepEqual(
    app.state.boms.map((b) => `${b.version} ${b.status}`),
    ["1 active", "1 active"],
  );
  assert.match(first.output, /^recipe: 2 made, 0 passed over$/m);
  assert.match(first.output, /^promotion: 2 made, 0 passed over$/m);

  // Each run planned at MAIN/PROD from its item's recipe, by its reference
  // (W5, W6; M1b).
  const placeOf = (code) => app.state.places.find((p) => p.code === code).id;
  const prod = placeOf("PROD");
  assert.equal(app.state.places.find((p) => p.id === prod).parentId, main.id);
  const [tablets, kit] = app.state.boms.map((b) => b.id);
  assert.deepEqual(
    api.sent("POST /v1/production-orders"),
    [
      ["DEMO-R1", "ZN-100", tablets, "100"],
      ["DEMO-R2", "KIT-3", kit, "10"],
      ["DEMO-R3", "ZN-100", tablets, "100"],
    ].map(([reference, sku, bomId, quantityPlanned]) => ({
      outputVariantId: variantOf(sku),
      bomId,
      locationId: prod,
      quantityPlanned,
      reference,
    })),
  );
  // Released from the shelf most lines are on, each other line from its
  // own: the tablets' from A-03, where DEMO-P4 put them; the kit's from
  // A-02, VC-60 from A-01 and BOX-S from A-03, where #925's set put them.
  assert.deepEqual(api.sent("POST /v1/production-orders/{id}/release"), [
    { sourceLocationId: placeOf("A-03") },
    {
      sourceLocationId: placeOf("A-02"),
      overrides: [
        {
          componentVariantId: variantOf("VC-60"),
          sourceLocationId: placeOf("A-01"),
        },
        {
          componentVariantId: variantOf("BOX-S"),
          sourceLocationId: placeOf("A-03"),
        },
      ],
    },
    { sourceLocationId: placeOf("A-03") },
  ]);
  // Each component moved to MAIN/PROD, its lots earliest expiry first.
  const skuOf = (variantId) =>
    app.state.variants.find((v) => v.id === variantId).sku;
  const shelfOf = (placeId) =>
    app.state.places.find((p) => p.id === placeId).code;
  assert.deepEqual(
    app.state.runs.map((run) =>
      run.issued.map(
        (moved) =>
          `${skuOf(moved.variantId)} ${moved.lot ?? "-"} ${moved.quantity} ${shelfOf(moved.from)}>${shelfOf(moved.locationId)}`,
      ),
    ),
    [
      ["ZN-PWD ZNPWD-A 2.5 A-03>PROD", "BOTTLE-M - 100 A-03>PROD"],
      [
        "VC-60 VC60-A 10 A-01>PROD",
        "FO-90 FO90-A 10 A-02>PROD",
        "MAG-120 MAG120-A 10 A-02>PROD",
        "BOX-S - 10 A-03>PROD",
      ],
      ["ZN-PWD ZNPWD-A 2.5 A-03>PROD", "BOTTLE-M - 100 A-03>PROD"],
    ],
  );
  // The output into a lot by the day the server gives: the tablets' with
  // the powder's, the kit's with FO90-A's, soon to expire, so Home's
  // Expiring soon counts it too.
  assert.deepEqual(api.sent("POST /v1/production-orders/{id}/output"), [
    { quantity: "100", lot: { code: "ZN100-A", expiresAt: "2028-07-08" } },
    { quantity: "10", lot: { code: "KIT3-A", expiresAt: "2027-03-01" } },
  ]);
  assert.deepEqual(api.sent("POST /v1/production-orders/{id}/close"), [{}, {}]);
  assert.deepEqual(
    app.state.runs.map(
      (run) => `${run.reference} ${run.status} ${run.produced}`,
    ),
    ["DEMO-R1 completed 100", "DEMO-R2 completed 10", "DEMO-R3 released 0"],
  );
  assert.match(
    first.output,
    /^Made output DEMO-R2, 10 into lot KIT3-A, expiring 2027-03-01$/m,
  );
  assert.match(first.output, /^run: 3 made, 0 passed over$/m);
  assert.match(first.output, /^output: 2 made, 0 passed over$/m);
  assert.match(first.output, /^run close: 2 made, 0 passed over$/m);

  // DEMO-S2's return: two FO-90 to be credited, goods expected, received
  // into MAIN/RTN by the lot that shipped and joined to it; left open (W8).
  const s2 = app.order("DEMO-S2");
  const fo90 = s2.lines.find((line) => line.sku === "FO-90").id;
  assert.deepEqual(api.sent("POST /v1/return-authorizations"), [
    {
      orderId: s2.id,
      reason: "Two bottles arrived with broken seals (demo)",
      expectsGoods: true,
      lines: [{ lineId: fo90, quantity: "2", resolution: "credit" }],
    },
  ]);
  const [rma] = app.state.rmas;
  assert.deepEqual(api.sent("POST /v1/orders/{id}/returns"), [
    {
      toLocationId: placeOf("RTN"),
      returnAuthorizationId: rma.id,
      lines: [{ lineId: fo90, lots: [{ lotId: "lot-FO90-A", quantity: "2" }] }],
    },
  ]);
  assert.deepEqual([rma.status, rma.lines[0].received], ["open", 2]);
  // DEMO-SR1: ten damaged BOX-S on DEMO-P2, a credit wanted, shipped back
  // from A-03, where they are, waiting for the supplier (W9).
  assert.deepEqual(api.sent("POST /v1/supplier-returns"), [
    {
      orderId: app.order("DEMO-P2").id,
      supplierReturnNumber: "DEMO-SR1",
      lines: [
        {
          variantId: variantOf("BOX-S"),
          quantity: "10",
          reason: "damaged",
          answerWanted: "credit",
        },
      ],
    },
  ]);
  assert.deepEqual(api.sent("POST /v1/supplier-returns/{id}/ship-back"), [{}]);
  const [sr] = app.state.supplierReturns;
  assert.equal(sr.status, "sent");
  assert.deepEqual(sr.shippedFrom, [
    { locationId: placeOf("A-03"), quantity: 10 },
  ]);
  // The loans, the store's record and the goods borrowed, each carrying
  // the reference a second run finds it by (W10 to W12).
  const partnerOf = (code) =>
    app.state.partners.find((p) => p.code === code).id;
  assert.deepEqual(api.sent("POST /v1/lent-records"), [
    {
      kind: "loan",
      partnerId: partnerOf("DEMO-CUS-2"),
      purpose: "show",
      expectedBack: "2027-01-29",
      theirReference: "DEMO-L1",
      lines: [{ variantId: variantOf("MAG-120"), quantity: "6" }],
    },
    {
      kind: "loan",
      partnerId: partnerOf("DEMO-CUS-1"),
      purpose: "try_or_use",
      expectedBack: TODAY,
      theirReference: "DEMO-L2",
      lines: [{ variantId: variantOf("VC-60"), quantity: "2" }],
    },
    {
      kind: "consignment",
      partnerId: partnerOf("DEMO-CUS-3"),
      expectedBack: "2027-02-14",
      theirReference: "DEMO-C1",
      lines: [{ variantId: variantOf("VC-60"), quantity: "12" }],
    },
  ]);
  // Each handed over from MAIN, the lots earliest expiry first, from the
  // shelves inside it.
  assert.deepEqual(
    api.sent("POST /v1/lent-records/{id}/hand-over"),
    Array(3).fill({ fromLocationId: main.id }),
  );
  assert.deepEqual(
    app.state.lent.map(
      (r) =>
        `${r.theirReference} ${r.status} ${r.handedOver.map((m) => `${m.quantity} ${m.lot} ${shelfOf(m.from)}`).join(" ")}`,
    ),
    [
      "DEMO-L1 lent 6 MAG120-A A-02",
      "DEMO-L2 lent 2 VC60-A A-01",
      "DEMO-C1 lent 12 VC60-A A-01",
    ],
  );
  // Four reported sold through the run's day, at the file's price: a
  // draft invoice made with the store's sale (W12).
  const c1 = app.state.lent.find((r) => r.theirReference === "DEMO-C1");
  assert.deepEqual(api.sent("POST /v1/lent-records/{id}/report-sold"), [
    {
      reportNumber: "DEMO-C1-1",
      soldThrough: TODAY,
      lines: [
        {
          lineId: c1.lines[0].id,
          quantity: "4",
          unitPrice: "11.00",
          currency: "CAD",
        },
      ],
    },
  ]);
  assert.deepEqual(
    c1.sales.map((sale) => `${sale.reportNumber} ${sale.invoice.status}`),
    ["DEMO-C1-1 draft"],
  );
  assert.equal(c1.lines[0].quantity - c1.lines[0].sold, 8);
  assert.deepEqual(api.sent("POST /v1/borrowed-records"), [
    {
      partnerId: partnerOf("DEMO-SUP-2"),
      purpose: "to_use",
      giveBackBy: "2027-01-22",
      theirReference: "DEMO-B1",
      lines: [
        {
          description: "Label printer",
          quantity: "1",
          locationId: placeOf("A-01"),
        },
      ],
    },
  ]);
  for (const kind of [
    "customer return",
    "supplier return",
    "ship back",
    "borrowed",
    "consignment",
    "report sold",
  ]) {
    assert.match(
      first.output,
      new RegExp(`^${kind}: 1 made, 0 passed over$`, "m"),
      kind,
    );
  }
  assert.match(first.output, /^loan: 2 made, 0 passed over$/m);
  assert.match(first.output, /^hand-over: 3 made, 0 passed over$/m);
});

test("a count sheet left open holding a count not the file's stops the run, submitting nothing (ADR-101)", async (t) => {
  // Left counting, its first count made: the finish is never sent.
  const app = fakeApp({
    lose: { "PUT /v1/count-sheets/{id}/lines/{lineId}/count": [1] },
  });
  const first = await loadSet(t, await standIn(t, app.routes), SET, ["--yes"]);
  assert.equal(first.code, 1);
  const [sheet] = app.state.countSheets;
  sheet.lines.find((line) => line.countedQuantity).countedQuantity = "3.0000";

  const api = await standIn(t, app.routes);
  const again = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(
    again.last,
    "STOPPED: The count sheet open at MAIN/A-01 holds counts that are not the file's. Submit or cancel it, then run again.",
  );
  assert.deepEqual(api.writes(), []);
  assert.equal(sheet.status, "counting");
});

test("a second run makes nothing, and says each row passed over", async (t) => {
  const app = fakeApp();
  const first = await standIn(t, app.routes);
  assert.equal((await loadSet(t, first, SET, ["--yes"])).last, "DONE");

  const api = await standIn(t, app.routes);
  const again = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(again.last, "DONE", again.errors);
  assert.deepEqual(api.writes(), []);
  for (const line of [
    "Passed over base currency CAD: it exists",
    "Passed over place MAIN/RTN: it exists",
    "Passed over item GLOVE-M, Nitrile gloves, medium: it exists",
    "Passed over partner DEMO-CUS-2, Mountain Pharmacy (demo): it exists",
    "Passed over opening stock GLOVE-M, 8 at MAIN/A-03: it exists",
    "Passed over reorder point GLOVE-M: it exists",
    "Passed over purchase DEMO-P1 (fulfilled): it exists",
    "Passed over sale DEMO-S3 (confirmed): it exists",
    "Passed over sale DEMO-S4 (draft): it exists",
    "Passed over registered address 1 Demo Street, Vancouver: it exists",
    "Passed over tax number DEMO 000000000 RT0001: it exists",
    "Passed over tax code GST 5% (demo): it exists",
    "Passed over billing address DEMO-CUS-2: it exists",
    "Passed over cost GLOVE-M, 8 at MAIN/A-03: it exists",
    "Passed over invoice DEMO-S1 (issued): it exists",
    "Passed over invoice DEMO-S2 (draft): it exists",
    "Passed over purchase DEMO-P4 (fulfilled): it exists",
    "Passed over licence DEMO-NPN-0001: it exists",
    "Passed over recipe ZN-100 (active): it exists",
    "Passed over recipe KIT-3 (active): it exists",
    "Passed over place MAIN/PROD: it exists",
    "Passed over run DEMO-R1 (completed): it exists",
    "Passed over run DEMO-R2 (completed): it exists",
    "Passed over run DEMO-R3 (released): it exists",
    "Passed over customer return DEMO-S2 (open): it exists",
    "Passed over return received DEMO-S2 into MAIN/RTN: it exists",
    "Passed over supplier return DEMO-SR1 (sent): it exists",
    "Passed over loan DEMO-L1 (lent): it exists",
    "Passed over loan DEMO-L2 (lent): it exists",
    "Passed over borrowed DEMO-B1 (borrowed): it exists",
    "Passed over consignment DEMO-C1 (lent): it exists",
    "Passed over report sold DEMO-C1 DEMO-C1-1: it exists",
    "Passed over count sheet MAIN/A-01 (submitted): it exists",
  ]) {
    assert.ok(again.output.split("\n").includes(line), line);
  }
  assert.doesNotMatch(again.output, /^Made /m);
  assert.match(again.output, /^place: 0 made, 6 passed over$/m);
  assert.match(again.output, /^run: 0 made, 3 passed over$/m);
  assert.match(again.output, /^sale: 0 made, 4 passed over$/m);
  assert.match(again.output, /^invoice: 0 made, 2 passed over$/m);
});

test("an organization's own registered address, tax number and customer's address are kept, and the invoice issues with them (W2)", async (t) => {
  const own = {
    line1: "500 Example Road",
    line2: null,
    city: "Burnaby",
    region: "BC",
    postalCode: null,
    country: "CA",
  };
  const app = fakeApp({
    holds: {
      address: own,
      taxNumber: "EXAMPLE RT0001",
      partners: [
        {
          id: "partner-own",
          code: "DEMO-CUS-1",
          name: "Harbour Health Store (demo)",
          isCustomer: true,
          isSupplier: false,
        },
      ],
      addresses: [
        {
          id: "address-own",
          partnerId: "partner-own",
          line1: "9 Example Lane",
          isBilling: true,
          isActive: true,
        },
      ],
    },
  });
  const api = await standIn(t, app.routes);
  const run = await loadSet(t, api, SET, ["--yes"]);

  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(app.state.address, own);
  assert.equal(app.state.taxNumber, "EXAMPLE RT0001");
  assert.ok(!api.writes().includes("PUT /v1/organization/address"));
  assert.deepEqual(api.sent("PATCH /v1/organization"), [
    { baseCurrency: "CAD" },
  ]);
  assert.deepEqual(
    app.state.addresses.map((a) => a.line1),
    ["9 Example Lane", "34 Demo Street", "56 Demo Street"],
  );
  for (const line of [
    "Passed over registered address 500 Example Road, Burnaby: it exists",
    "Passed over tax number EXAMPLE RT0001: it exists",
    "Passed over billing address DEMO-CUS-1: it exists",
  ]) {
    assert.ok(run.output.split("\n").includes(line), line);
  }
  assert.deepEqual(
    app.invoices("DEMO-S1").map((i) => i.status),
    ["issued"],
  );
});

test("a customer holding a shipping address alone gains the set's billing address, and the invoice issues (W2)", async (t) => {
  const app = fakeApp({
    holds: {
      partners: [
        {
          id: "partner-own",
          code: "DEMO-CUS-1",
          name: "Harbour Health Store (demo)",
          isCustomer: true,
          isSupplier: false,
        },
      ],
      addresses: [
        {
          id: "address-shipping",
          partnerId: "partner-own",
          line1: "9 Example Lane",
          isBilling: false,
          isActive: true,
        },
      ],
    },
  });
  const api = await standIn(t, app.routes);
  const run = await loadSet(t, api, SET, ["--yes"]);

  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(
    app.state.addresses
      .filter((a) => a.partnerId === "partner-own")
      .map((a) => `${a.line1} ${a.isBilling}`),
    ["9 Example Lane false", "12 Demo Street true"],
  );
  assert.deepEqual(
    app.invoices("DEMO-S1").map((i) => i.status),
    ["issued"],
  );
});

test("a return a person raised on DEMO-S2 is left as it is, and the set's own, found by its reason, is made beside it (W8)", async (t) => {
  const app = fakeApp();
  const before = JSON.parse(readFileSync(SET, "utf8"));
  delete before.customerReturns;
  const first = await loadSet(
    t,
    await standIn(t, app.routes),
    setFile(t, before),
    ["--yes"],
  );
  assert.equal(first.last, "DONE", first.errors);

  // Between the two fills, someone in the demo raises a return on DEMO-S2.
  const s2 = app.order("DEMO-S2");
  const theirs = {
    id: "rma-theirs",
    number: "RMA-THEIRS",
    status: "open",
    orderId: s2.id,
    reason: "Wrong flavour",
    expectsGoods: true,
    lines: [
      {
        id: "rma-line-theirs",
        orderLineId: s2.lines.find((line) => line.sku === "FO-90").id,
        quantity: 1,
        resolution: "replace",
        received: 0,
      },
    ],
  };
  app.state.rmas.push(theirs);
  const snapshot = structuredClone(theirs);

  const run = await loadSet(t, await standIn(t, app.routes), SET, ["--yes"]);
  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(
    app.state.rmas.find((rma) => rma.id === "rma-theirs"),
    snapshot,
  );
  const ours = app.state.rmas.filter((rma) => rma.id !== "rma-theirs");
  assert.deepEqual(
    ours.map((rma) => [rma.reason, rma.lines.map((line) => line.received)]),
    [["Two bottles arrived with broken seals (demo)", [2]]],
  );
});

test("a consignment found without the item its report names stops, saying what to do, and reports nothing (W12)", async (t) => {
  const app = fakeApp();
  const before = JSON.parse(readFileSync(SET, "utf8"));
  before.consignments[0].lines = [{ item: "MAG-120", quantity: "2" }];
  delete before.consignments[0].reports;
  const first = await loadSet(
    t,
    await standIn(t, app.routes),
    setFile(t, before),
    ["--yes"],
  );
  assert.equal(first.last, "DONE", first.errors);

  const api = await standIn(t, app.routes);
  const run = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(run.code, 1);
  assert.match(
    run.last,
    /^STOPPED: DEMO-C1 has no line for VC-60, so it cannot be reported sold as the file plans: /,
  );
  assert.ok(!api.writes().includes("POST /v1/lent-records/{id}/report-sold"));
});

test("a hand-over whose retry finds no record is sent again, never taken as done (W10)", async (t) => {
  const app = fakeApp();
  const { routes } = app;
  const handOver = routes["POST /v1/lent-records/{id}/hand-over"];
  const list = routes["GET /v1/lent-records"];
  let missed = false;
  let dropped = false;
  // Its first call's connection drops before the server does it; the
  // look-up after the wait finds nothing once, as a search not yet caught
  // up would.
  routes["POST /v1/lent-records/{id}/hand-over"] = (request) => {
    if (!dropped) {
      dropped = true;
      missed = true;
      return { drop: true };
    }
    return handOver(request);
  };
  routes["GET /v1/lent-records"] = (request) => {
    if (missed) {
      missed = false;
      return { body: { entries: [], nextCursor: null } };
    }
    return list(request);
  };
  const run = await loadSet(t, await standIn(t, routes), SET, ["--yes"]);

  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(
    app.state.lent.map((record) => [record.theirReference, record.status]),
    [
      ["DEMO-L1", "lent"],
      ["DEMO-L2", "lent"],
      ["DEMO-C1", "lent"],
    ],
  );
});

test("a run stopped after DEMO-S1's invoice was drafted goes on to issue it, making no second invoice (W3)", async (t) => {
  const app = fakeApp({ refuse: { "POST /v1/invoices/{id}/issue": [1] } });
  const stopped = await loadSet(t, await standIn(t, app.routes), SET, [
    "--yes",
  ]);
  assert.match(
    stopped.last,
    /^STOPPED: POST \/v1\/invoices\/\{id\}\/issue answered 409/,
  );
  assert.deepEqual(
    app.invoices("DEMO-S1").map((i) => i.status),
    ["draft"],
  );
  assert.deepEqual(app.invoices("DEMO-S2"), []);

  const api = await standIn(t, app.routes);
  const done = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(done.last, "DONE", done.errors);
  assert.deepEqual(api.writes(), [
    "POST /v1/invoices/{id}/issue",
    "POST /v1/invoices",
    ...LICENCE_AND_RECIPES,
    ...RUNS,
    ...WITH_OTHERS,
    ...COUNT,
  ]);
  for (const line of [
    "Passed over invoice DEMO-S1 (draft): it exists",
    `Made issue DEMO-S1's invoice on ${TODAY}`,
    "Made invoice DEMO-S2",
  ]) {
    assert.ok(done.output.split("\n").includes(line), line);
  }
  assert.deepEqual(
    ["DEMO-S1", "DEMO-S2"].map((sale) =>
      app.invoices(sale).map((i) => `${i.status} ${i.invoiceDate}`),
    ),
    [[`issued ${TODAY}`], ["draft null"]],
  );
});

test("the set of #925 is this set's, unchanged, and loads alone, making and reading none of the wider set's kinds (W1)", async (t) => {
  const set = set925();
  assert.equal(
    createHash("sha256").update(JSON.stringify(set)).digest("hex"),
    SET_925_SHA256,
  );

  const app = fakeApp();
  const api = await standIn(t, app.routes);
  const run = await loadSet(t, api, setFile(t, set), ["--yes"]);
  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(api.writes(), FIRST_RUN_925);
  assert.deepEqual(
    api
      .routes()
      .filter((route) =>
        /tax-codes|addresses|needs-cost|invoices|\/shipments$|licences|boms|production-orders|return|lent-records|borrowed-records|count-sheets/.test(
          route,
        ),
      )
      .filter((route) => route.startsWith("GET ")),
    [],
  );
  for (const kind of WIDER_KINDS) {
    assert.doesNotMatch(run.output, new RegExp(`^${kind}: `, "m"), kind);
  }
});

test("an organization filled by #925's set gains the wider set's rows alone, passing over every row of #925's (W14)", async (t) => {
  const app = fakeApp();
  const before = await loadSet(
    t,
    await standIn(t, app.routes),
    setFile(t, set925()),
    ["--yes"],
  );
  assert.equal(before.last, "DONE", before.errors);

  const api = await standIn(t, app.routes);
  const wider = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(wider.last, "DONE", wider.errors);
  assert.deepEqual(api.writes(), [
    ...PAPERS,
    PROD,
    ...MADE_ITEMS,
    STORE,
    ...BILLING_ADDRESSES,
    COST,
    ...P4,
    ...INVOICES,
    ...LICENCE_AND_RECIPES,
    ...RUNS,
    ...WITH_OTHERS,
    ...COUNT,
  ]);
  for (const kind of [
    "base currency",
    "opening stock",
    "reorder point",
    "sale",
  ]) {
    assert.match(
      wider.output,
      new RegExp(`^${kind}: 0 made, \\d+ passed over$`, "m"),
      kind,
    );
  }
  // #925's five places, five items and three purchases passed over; the
  // wider set's MAIN/PROD, four items and DEMO-P4 made (W5, W6).
  assert.match(wider.output, /^place: 1 made, 5 passed over$/m);
  assert.match(wider.output, /^item: 4 made, 5 passed over$/m);
  assert.match(wider.output, /^purchase: 1 made, 3 passed over$/m);
  // The store made, #925's four partners passed over (W12).
  assert.match(wider.output, /^partner: 1 made, 4 passed over$/m);
  assert.deepEqual(
    app.invoices("DEMO-S1").map((i) => i.status),
    ["issued"],
  );
});

test("a run stopped after DEMO-P1 was made goes on to confirm and receive it, receiving nothing twice", async (t) => {
  const app = fakeApp({
    refuse: {
      "PATCH /v1/orders/{id}": [1],
      "POST /v1/orders/{id}/lines/{lineId}/receipts": [2],
    },
  });
  const made = await standIn(t, app.routes);
  const stopped = await loadSet(t, made, SET, ["--yes"]);
  assert.match(
    stopped.last,
    /^STOPPED: PATCH \/v1\/orders\/\{id\} answered 409/,
  );
  assert.equal(app.order("DEMO-P1").status, "draft");

  const confirmed = await standIn(t, app.routes);
  const once = await loadSet(t, confirmed, SET, ["--yes"]);
  assert.match(
    once.output,
    /^Passed over purchase DEMO-P1 \(draft\): it exists$/m,
  );
  assert.match(once.output, /^Made confirmation DEMO-P1$/m);
  assert.match(
    once.last,
    /^STOPPED: POST \/v1\/orders\/\{id\}\/lines\/\{lineId\}\/receipts answered 409/,
  );

  const api = await standIn(t, app.routes);
  const done = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(done.last, "DONE", done.errors);
  assert.match(
    done.output,
    /^Passed over purchase DEMO-P1 \(confirmed\): it exists$/m,
  );
  assert.match(
    done.output,
    /^Passed over receipt DEMO-P1 VC-60 lot VC60-A at MAIN\/A-01: it exists$/m,
  );
  assert.match(
    done.output,
    /^Made receipt DEMO-P1 VC-60 lot VC60-B, 60 at MAIN\/A-01$/m,
  );
  assert.equal(
    app.state.orders.filter((o) => o.reference === "DEMO-P1").length,
    1,
  );
  assert.deepEqual(
    app.order("DEMO-P1").receipts.map((r) => `${r.lotCode} ${r.received}`),
    ["VC60-A 60.0000", "VC60-B 60.0000", "FO90-A 48.0000"],
  );
  assert.equal(app.order("DEMO-P1").status, "fulfilled");
  assert.equal(app.order("DEMO-S4").status, "draft");
});

test("an order made though its answer was lost is found again, not made twice", async (t) => {
  const app = fakeApp({ drop: { "POST /v1/orders": [1] } });
  const api = await standIn(t, app.routes);
  const run = await loadSet(t, api, SET, ["--yes"]);

  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(run.waits, [2]);
  assert.match(run.output, /^POST \/v1\/orders: the connection dropped/m);
  assert.equal(
    app.state.orders.filter((o) => o.reference === "DEMO-P1").length,
    1,
  );
  assert.equal(app.order("DEMO-P1").status, "fulfilled");
});

/**
 * The creates a unique index holds to one, tried again after a 504; every
 * other write a 504 stops (keyed, W13).
 */
const KEYED = [
  "POST /v1/tax-codes",
  "POST /v1/locations",
  "POST /v1/products",
  "POST /v1/partners",
  "POST /v1/stock/reorder-points/{variantId}",
  "POST /v1/invoices",
  "POST /v1/product-licences",
];

test("a create left unmarked answered 504 stops, sending no second, and one marked keyed by its unique index is tried again (W13)", async (t) => {
  const timedOut = { status: 504, body: { message: "Gateway timeout." } };
  const api = await standIn(t, { ...PLACES, "POST /v1/locations": timedOut });
  const unmarked = await load(t, api, ["--yes"], { fill: places });

  assert.equal(unmarked.code, 1);
  assert.match(
    unmarked.last,
    /^STOPPED: POST \/v1\/locations answered 504: .*Run the same command again in a minute/,
  );
  assert.equal(
    api.writes().filter((sent) => sent === "POST /v1/locations").length,
    1,
  );
  assert.deepEqual(unmarked.waits, []);

  let calls = 0;
  const once = await standIn(t, {
    ...PLACES,
    "POST /v1/locations": () =>
      ++calls === 1 ? timedOut : PLACES["POST /v1/locations"],
  });
  const keyed = await load(t, once, ["--yes"], {
    fill: (tools) =>
      places({
        ...tools,
        make: (kind, label, method, pattern, request) =>
          tools.make(kind, label, method, pattern, {
            ...request,
            keyed: "locations_org_root_code_key",
          }),
      }),
  });
  assert.equal(keyed.last, "DONE", keyed.errors);
  assert.equal(calls, 2);
});

test("every write of the set but the keyed creates, answered 504, stops the run unsent again, and the same command finishes it (W13)", async (t) => {
  const clean = fakeApp();
  const first = await standIn(t, clean.routes);
  assert.equal((await loadSet(t, first, SET, ["--yes"])).last, "DONE");
  const writes = [...new Set(first.writes())].filter(
    (route) =>
      route !== SIGN_IN && route !== SIGN_OUT && !KEYED.includes(route),
  );
  assert.ok(writes.length > 20, writes.join(", "));

  for (const route of writes) {
    // Its first call made, then answered 504, as a proxy that stopped waiting would.
    const app = fakeApp({ lose: { [route]: [1] } });
    const api = await standIn(t, app.routes);
    const stopped = await loadSet(t, api, SET, ["--yes"]);

    assert.ok(
      stopped.last.startsWith(`STOPPED: ${route} answered 504: `),
      `${route}: ${stopped.last}`,
    );
    assert.equal(api.writes().filter((sent) => sent === route).length, 1);

    const again = await loadSet(t, await standIn(t, app.routes), SET, [
      "--yes",
    ]);
    assert.equal(again.last, "DONE", `${route}: ${again.errors}`);
    assert.deepEqual(app.state, clean.state, route);
  }
});

test("a 504 on a create no unique key protects, an order, opening stock, a partner's address, a recipe, a run or its output, a return or its goods, a lent or borrowed record or a report, stops the run unsent again, and the same command passes over what landed", async (t) => {
  const clean = fakeApp();
  const first = await loadSet(t, await standIn(t, clean.routes), SET, [
    "--yes",
  ]);
  assert.equal(first.last, "DONE", first.errors);

  for (const [route, passedOver] of [
    ["POST /v1/orders", "Passed over purchase DEMO-P1 (draft): it exists"],
    [
      "POST /v1/stock/movements",
      "Passed over opening stock GLOVE-M, 8 at MAIN/A-03: it exists",
    ],
    [
      "POST /v1/partners/{partnerId}/addresses",
      "Passed over billing address DEMO-CUS-1: it exists",
    ],
    // The draft that landed goes on to its promotion, no second version made.
    ["POST /v1/boms", "Passed over recipe ZN-100 (draft): it exists"],
    // The run that landed goes on to its release; the output that landed
    // is not recorded again, and the run goes on to its close.
    [
      "POST /v1/production-orders",
      "Passed over run DEMO-R1 (draft): it exists",
    ],
    [
      "POST /v1/production-orders/{id}/output",
      "Passed over output DEMO-R1: it exists",
    ],
    // The authorization that landed goes on to its goods; the goods that
    // landed are not received again (W8).
    [
      "POST /v1/return-authorizations",
      "Passed over customer return DEMO-S2 (open): it exists",
    ],
    [
      "POST /v1/orders/{id}/returns",
      "Passed over return received DEMO-S2 into MAIN/RTN: it exists",
    ],
    // The return that landed goes on to be shipped back (W9).
    [
      "POST /v1/supplier-returns",
      "Passed over supplier return DEMO-SR1 (open): it exists",
    ],
    // The record that landed goes on to its hand-over (W10).
    [
      "POST /v1/lent-records",
      "Passed over loan DEMO-L1 (to_hand_over): it exists",
    ],
    [
      "POST /v1/borrowed-records",
      "Passed over borrowed DEMO-B1 (borrowed): it exists",
    ],
    // The report that landed is not reported again (W12).
    [
      "POST /v1/lent-records/{id}/report-sold",
      "Passed over report sold DEMO-C1 DEMO-C1-1: it exists",
    ],
    // The sheet that landed goes on to its counts (ADR-101).
    [
      "POST /v1/count-sheets",
      "Passed over count sheet MAIN/A-01 (counting): it exists",
    ],
  ]) {
    // Its first call made, then answered 504, as a proxy that stopped waiting would.
    const app = fakeApp({ lose: { [route]: [1] } });
    const api = await standIn(t, app.routes);
    const stopped = await loadSet(t, api, SET, ["--yes"]);

    assert.equal(stopped.code, 1, route);
    assert.ok(
      stopped.last.startsWith(`STOPPED: ${route} answered 504: `),
      stopped.last,
    );
    assert.match(stopped.last, /Run the same command again in a minute/);
    assert.equal(api.writes().filter((sent) => sent === route).length, 1);
    assert.deepEqual(stopped.waits, [], route);
    assert.equal(api.routes().at(-1), SIGN_OUT);

    const again = await loadSet(t, await standIn(t, app.routes), SET, [
      "--yes",
    ]);
    assert.equal(again.last, "DONE", again.errors);
    assert.ok(again.output.split("\n").includes(passedOver), passedOver);
    assert.deepEqual(app.state, clean.state, route);
  }
});

test("every write whose answer is lost after it was done is looked for again, and nothing is done twice", async (t) => {
  const clean = fakeApp();
  const first = await loadSet(t, await standIn(t, clean.routes), SET, [
    "--yes",
  ]);
  assert.equal(first.last, "DONE", first.errors);

  const writes = Object.keys(clean.routes).filter(
    (route) => !route.startsWith("GET "),
  );
  // Each write route's first call made, then its connection dropped; a
  // keyed create's second made, then answered 504, which every other
  // write stops on (above).
  const app = fakeApp({
    drop: Object.fromEntries(writes.map((route) => [route, [1]])),
    lose: Object.fromEntries(KEYED.map((route) => [route, [2]])),
  });
  const api = await standIn(t, app.routes);
  const run = await loadSet(t, api, SET, ["--yes"]);

  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(app.state, clean.state);
  const lines = run.output.split("\n");
  for (const route of writes) {
    const said = `${route}: the connection dropped`;
    assert.ok(
      lines.some((line) => line.startsWith(said)),
      route,
    );
  }
  assert.doesNotMatch(run.output, /answered 409/);
});

test("a write that cannot be looked for again is refused before it is sent", async (t) => {
  const api = await standIn(t, PLACES);
  const bare = await load(t, api, ["--yes"], {
    fill: ({ make }) =>
      make("place", "RTN", "POST", "/v1/locations", { body: { code: "RTN" } }),
  });

  assert.equal(bare.code, 1);
  assert.match(
    bare.last,
    /POST \/v1\/locations gives no way to look for what a lost answer made/,
  );
  assert.deepEqual(api.writes(), []);
});

test("a second, smaller file of a place, an item and its opening stock alone loads (R9)", async (t) => {
  const app = fakeApp();
  const api = await standIn(t, app.routes);
  const file = setFile(t, {
    places: [{ code: "STORE", name: "Back store", type: "site" }],
    items: [
      { code: "TEA-20", name: "Green tea, 20 bags", type: "good", unit: "box" },
    ],
    openingStock: [{ item: "TEA-20", place: "STORE", quantity: "12.5" }],
  });
  const run = await loadSet(t, api, file, ["--yes"]);

  assert.equal(run.last, "DONE", run.errors);
  assert.deepEqual(api.writes(), [
    "POST /v1/locations",
    "POST /v1/products",
    "POST /v1/stock/movements",
  ]);
  assert.ok(!api.routes().includes("GET /v1/organization"));
  assert.equal(app.state.stock[0].quantity, 12.5);
  assert.match(run.output, /^opening stock: 1 made, 0 passed over$/m);
});

test("a file with a wrong field stops before any request, each named with its place in the file", async (t) => {
  const api = await standIn(t, fakeApp().routes);
  const set = JSON.parse(readFileSync(SET, "utf8"));
  set.items[1].sku = "FO-90";
  set.purchases[0].lines[0].price = 4.2;
  set.sales[0].status = "shipped";
  const shape = await loadSet(t, api, setFile(t, set), ["--yes"]);

  assert.equal(shape.code, 1);
  assert.match(
    shape.errors,
    /set\.json, items\[1\]\.sku: not a field here, of code, name, type, unit, lots/,
  );
  assert.match(
    shape.errors,
    /purchases\[0\]\.lines\[0\]\.price: not a price as text/,
  );
  assert.match(
    shape.errors,
    /sales\[0\]\.status: not one of draft, confirmed, closed/,
  );

  const sum = JSON.parse(readFileSync(SET, "utf8"));
  sum.purchases[0].lines[0].receive[1].quantity = "50";
  delete sum.purchases[0].lines[1].receive[0].lot;
  const together = await loadSet(t, api, setFile(t, sum), ["--yes"]);
  assert.match(
    together.errors,
    /purchases\[0\]\.lines\[0\]\.receive: its quantities make 110, not the line's 120/,
  );
  assert.match(
    together.errors,
    /purchases\[0\]\.lines\[1\]\.receive\[0\]\.lot: missing, since FO-90 tracks lots/,
  );

  // The wider set's fields (W1).
  const papers = JSON.parse(readFileSync(SET, "utf8"));
  papers.registeredAddress.country = "Canada";
  papers.partners[2].billingAddress.street = "12 Demo Street";
  papers.taxCodes[0].taxes[0].rate = "105";
  papers.openingStock[0].cost = 9.5;
  papers.invoices[1].status = "sent";
  const wider = await loadSet(t, api, setFile(t, papers), ["--yes"]);
  for (const wrong of [
    /registeredAddress\.country: not a country's two capitals/,
    /partners\[2\]\.billingAddress\.street: not a field here, of line1, line2, city, region, postalCode, country/,
    /taxCodes\[0\]\.taxes\[0\]\.rate: not a rate from 0 to 100 percent/,
    /openingStock\[0\]\.cost: not a price as text/,
    /invoices\[1\]\.status: not one of draft, issued/,
  ]) {
    assert.match(wider.errors, wrong);
  }

  const made = JSON.parse(readFileSync(SET, "utf8"));
  made.licences[0].expiresAt = "2027-02-14";
  delete made.licences[0].authority;
  made.recipes[0].quantity = "0";
  made.recipes[1].lines = [];
  const madeWrong = await loadSet(t, api, setFile(t, made), ["--yes"]);
  for (const wrong of [
    /licences\[0\]\.expiresAt: not a field here, of number, authority, expiresInDays/,
    /licences\[0\]\.authority: missing/,
    /recipes\[0\]\.quantity: not a quantity above 0/,
    /recipes\[1\]\.lines: not a list of one row or more/,
  ]) {
    assert.match(madeWrong.errors, wrong);
  }

  const twice = JSON.parse(readFileSync(SET, "utf8"));
  twice.licences.push({ ...twice.licences[0] });
  twice.recipes[1].item = "ZN-100";
  twice.recipes[0].lines[1].item = "ZN-100";
  const twiceWrong = await loadSet(t, api, setFile(t, twice), ["--yes"]);
  for (const wrong of [
    /licences\[1\]: the licence DEMO-NPN-0001 a second time/,
    /recipes\[1\]: the item ZN-100 a second time/,
    /recipes\[0\]\.lines\[1\]\.item: ZN-100 is the item the recipe makes/,
  ]) {
    assert.match(twiceWrong.errors, wrong);
  }

  const billed = JSON.parse(readFileSync(SET, "utf8"));
  billed.invoices[0].sale = "DEMO-S3";
  billed.invoices[1].status = "issued";
  const unbilled = await loadSet(t, api, setFile(t, billed), ["--yes"]);
  assert.match(
    unbilled.errors,
    /invoices\[0\]\.sale: DEMO-S3 is not a closed sale of the file, so it has no shipment to invoice/,
  );
  assert.match(
    unbilled.errors,
    /invoices\[1\]\.taxCode: missing, since an issued invoice has a tax code on every line/,
  );

  // The runs' fields (W1), then what their rows say together: never made
  // or picked at a place with places inside it, as MAIN (M1b).
  const runShape = JSON.parse(readFileSync(SET, "utf8"));
  runShape.runs[0].status = "completed";
  delete runShape.runs[1].overrides[0].from;
  const runShapeWrong = await loadSet(t, api, setFile(t, runShape), ["--yes"]);
  for (const wrong of [
    /runs\[0\]\.status: not one of released, closed/,
    /runs\[1\]\.overrides\[0\]\.from: missing/,
  ]) {
    assert.match(runShapeWrong.errors, wrong);
  }
  const runRows = JSON.parse(readFileSync(SET, "utf8"));
  runRows.runs[0].at = "MAIN";
  runRows.runs[1].overrides[0].item = "GLOVE-M";
  runRows.runs[1].overrides[1].from = "MAIN";
  delete runRows.runs[1].lot;
  runRows.runs[2].lot = "ZN100-B";
  runRows.runs[2].reference = "DEMO-R1";
  runRows.runs.push({
    ...runRows.runs[2],
    reference: "DEMO-R4",
    item: "VC-60",
  });
  const runRowsWrong = await loadSet(t, api, setFile(t, runRows), ["--yes"]);
  for (const wrong of [
    /runs\[0\]\.at: MAIN has places inside it, and stock sits only at a place with nothing inside it/,
    /runs\[1\]\.overrides\[0\]\.item: GLOVE-M is not a line of KIT-3's recipe/,
    /runs\[1\]\.overrides\[1\]\.from: MAIN has places inside it/,
    /runs\[1\]\.lot: missing, since KIT-3 tracks lots/,
    /runs\[2\]\.lot: only for a closed run, whose output it holds/,
    /runs\[2\]: the reference DEMO-R1 a second time/,
    /runs\[3\]\.item: no recipe of the file makes VC-60, so a run of it has nothing to issue/,
  ]) {
    assert.match(runRowsWrong.errors, wrong);
  }

  // The returns' and the goods with others' fields (W1), then what their
  // rows say together (W8 to W12).
  const othersShape = JSON.parse(readFileSync(SET, "utf8"));
  othersShape.customerReturns[0].lines[0].resolution = "refund";
  othersShape.supplierReturns[0].lines[0].reason = "other";
  othersShape.loans[1].backInDays = -1;
  othersShape.loans[0].purpose = "for a show";
  delete othersShape.borrowed[0].lines[0].place;
  othersShape.consignments[0].reports[0].lines[0].price = 11;
  const othersShapeWrong = await loadSet(t, api, setFile(t, othersShape), [
    "--yes",
  ]);
  for (const wrong of [
    /customerReturns\[0\]\.lines\[0\]\.resolution: not one of credit, replace, none/,
    /supplierReturns\[0\]\.lines\[0\]\.reason: not one of damaged, wrong_item, too_many, expired_or_quality, recalled/,
    /loans\[1\]\.backInDays: not a whole number of days after the run's day, from 0 to 3650/,
    /loans\[0\]\.purpose: not one of try_or_use, show, repair/,
    /borrowed\[0\]\.lines\[0\]\.place: missing/,
    /consignments\[0\]\.reports\[0\]\.lines\[0\]\.price: not a price as text/,
  ]) {
    assert.match(othersShapeWrong.errors, wrong);
  }
  const othersRows = JSON.parse(readFileSync(SET, "utf8"));
  othersRows.customerReturns[0].sale = "DEMO-S3";
  othersRows.customerReturns.push({
    ...othersRows.customerReturns[0],
    sale: "DEMO-S1",
    to: "MAIN",
  });
  othersRows.supplierReturns[0].lines[0].item = "VC-60";
  // Both loans carry the consignment's reference: the second loan is named
  // at its own place, and a loan beside a consignment is no clash, since
  // each is found again by its kind.
  othersRows.loans[0].reference = "DEMO-C1";
  othersRows.loans[1].reference = "DEMO-C1";
  othersRows.borrowed[0].lines[0].item = "BOX-S";
  othersRows.consignments[0].reports[0].lines[0].item = "MAG-120";
  const othersRowsWrong = await loadSet(t, api, setFile(t, othersRows), [
    "--yes",
  ]);
  for (const wrong of [
    /customerReturns\[0\]\.sale: DEMO-S3 is not a closed sale of the file, so nothing of it can go back/,
    /customerReturns\[1\]\.lines\[0\]\.item: FO-90 is not a line of DEMO-S1/,
    /customerReturns\[1\]\.to: MAIN has places inside it/,
    /supplierReturns\[0\]\.lines\[0\]\.item: VC-60 is not a line of DEMO-P2/,
    /loans\[1\]: the reference DEMO-C1 a second time/,
    /borrowed\[0\]\.lines\[0\]: an item or a description, one of the two/,
    /consignments\[0\]\.reports\[0\]\.lines\[0\]\.item: MAG-120 is not a line of DEMO-C1/,
  ]) {
    assert.match(othersRowsWrong.errors, wrong);
  }
  assert.equal(
    othersRowsWrong.errors.match(/DEMO-C1 a second time/g)?.length,
    1,
    othersRowsWrong.errors,
  );
  assert.deepEqual(api.routes(), []);
});

test("a value a later run finds its row by, with a space at either end, stops before any request, named with its place in the file", async (t) => {
  // The server trims each, so a second run would look for the file's own
  // and miss it: a customer's return raised again, a code made twice.
  const api = await standIn(t, fakeApp().routes);
  const spaced =
    /: starts or ends with a space, which the server trims, so a later run would not find it again/;

  const reason = JSON.parse(readFileSync(SET, "utf8"));
  reason.customerReturns[0].reason += " ";
  const reasonWrong = await loadSet(t, api, setFile(t, reason), ["--yes"]);
  assert.equal(reasonWrong.code, 1);
  assert.match(
    reasonWrong.errors,
    new RegExp(/customerReturns\[0\]\.reason/.source + spaced.source),
  );
  assert.deepEqual(api.routes(), []);

  const code = JSON.parse(readFileSync(SET, "utf8"));
  code.items[0].code = ` ${code.items[0].code}`;
  const codeWrong = await loadSet(t, api, setFile(t, code), ["--yes"]);
  assert.equal(codeWrong.code, 1);
  assert.match(
    codeWrong.errors,
    new RegExp(/items\[0\]\.code/.source + spaced.source),
  );
  assert.deepEqual(api.routes(), []);

  // Every other value a later run matches by: each code, reference and
  // number, the licence's number and the tax code's name.
  const every = JSON.parse(readFileSync(SET, "utf8"));
  const places = [
    [every.taxCodes[0], "name", "taxCodes[0].name"],
    [every.places[1], "code", "places[1].code"],
    [every.partners[0], "code", "partners[0].code"],
    [
      every.purchases[0].lines[0].receive[0],
      "lot",
      "purchases[0].lines[0].receive[0].lot",
    ],
    [every.purchases[0], "reference", "purchases[0].reference"],
    [every.sales[0], "reference", "sales[0].reference"],
    [every.licences[0], "number", "licences[0].number"],
    [every.runs[0], "reference", "runs[0].reference"],
    [every.runs[0], "lot", "runs[0].lot"],
    [every.supplierReturns[0], "number", "supplierReturns[0].number"],
    [every.loans[0], "reference", "loans[0].reference"],
    [every.borrowed[0], "reference", "borrowed[0].reference"],
    [every.consignments[0], "reference", "consignments[0].reference"],
    [
      every.consignments[0].reports[0],
      "number",
      "consignments[0].reports[0].number",
    ],
  ];
  places.forEach(([row, key], n) => {
    row[key] = n % 2 === 0 ? `${row[key]} ` : ` ${row[key]}`;
  });
  const everyWrong = await loadSet(t, api, setFile(t, every), ["--yes"]);
  for (const [, , place] of places) {
    assert.ok(everyWrong.errors.includes(place + spaced.source), place);
  }
  assert.deepEqual(api.routes(), []);
});

test("a name neither the file nor the organization holds stops it after the reads, before any write", async (t) => {
  const api = await standIn(t, fakeApp().routes);
  const run = await loadSet(
    t,
    api,
    setFile(t, {
      openingStock: [{ item: "TEA-20", place: "STORE", quantity: "1" }],
    }),
    ["--yes"],
  );

  assert.equal(run.code, 1);
  assert.match(
    run.last,
    /openingStock\[0\]\.item: the item TEA-20 is neither in the file nor in the organization/,
  );
  assert.match(
    run.last,
    /openingStock\[0\]\.place: the place STORE is neither/,
  );
  assert.match(run.last, /Nothing was written\.$/);
  assert.deepEqual(api.writes(), []);

  // An invoice's tax code, as the file names it.
  const untaxed = JSON.parse(readFileSync(SET, "utf8"));
  delete untaxed.taxCodes;
  const codes = await standIn(t, fakeApp().routes);
  const coded = await loadSet(t, codes, setFile(t, untaxed), ["--yes"]);
  assert.match(
    coded.last,
    /invoices\[0\]\.taxCode: the tax code GST 5% \(demo\) is neither in the file nor in the organization/,
  );
  assert.deepEqual(codes.writes(), []);

  // A recipe's licence and its line's item, as the file names them.
  const unlicensed = JSON.parse(readFileSync(SET, "utf8"));
  delete unlicensed.licences;
  unlicensed.recipes[1].lines[0].item = "VC-90";
  // The kit run's override follows its recipe's line.
  unlicensed.runs[1].overrides[0].item = "VC-90";
  const recipes = await standIn(t, fakeApp().routes);
  const named = await loadSet(t, recipes, setFile(t, unlicensed), ["--yes"]);
  assert.match(
    named.last,
    /recipes\[0\]\.licence: the licence DEMO-NPN-0001 is neither in the file nor in the organization/,
  );
  assert.match(
    named.last,
    /recipes\[1\]\.lines\[0\]\.item: the item VC-90 is neither/,
  );
  assert.deepEqual(recipes.writes(), []);

  // A run's places, as the file names them.
  const unplaced = JSON.parse(readFileSync(SET, "utf8"));
  unplaced.runs[0].at = "MAIN/PRD";
  unplaced.runs[1].overrides[0].from = "MAIN/B-01";
  const runs = await standIn(t, fakeApp().routes);
  const placed = await loadSet(t, runs, setFile(t, unplaced), ["--yes"]);
  assert.match(
    placed.last,
    /runs\[0\]\.at: the place MAIN\/PRD is neither in the file nor in the organization/,
  );
  assert.match(
    placed.last,
    /runs\[1\]\.overrides\[0\]\.from: the place MAIN\/B-01 is neither/,
  );
  assert.deepEqual(runs.writes(), []);

  // The partners, items and places of the goods with others, as the file
  // names them.
  const unheld = JSON.parse(readFileSync(SET, "utf8"));
  unheld.loans[0].partner = "DEMO-CUS-9";
  unheld.consignments[0].from = "STORE";
  unheld.borrowed[0].lines[0].place = "MAIN/B-01";
  unheld.customerReturns[0].to = "MAIN/RTN-2";
  const others = await standIn(t, fakeApp().routes);
  const held = await loadSet(t, others, setFile(t, unheld), ["--yes"]);
  for (const wrong of [
    /loans\[0\]\.partner: the partner DEMO-CUS-9 is neither/,
    /consignments\[0\]\.from: the place STORE is neither/,
    /borrowed\[0\]\.lines\[0\]\.place: the place MAIN\/B-01 is neither/,
    /customerReturns\[0\]\.to: the place MAIN\/RTN-2 is neither/,
  ]) {
    assert.match(held.last, wrong);
  }
  assert.deepEqual(others.writes(), []);
});

test("a run stopped after a recipe was made goes on to promote it, making no second version (W5)", async (t) => {
  const app = fakeApp({ refuse: { "POST /v1/boms/{id}/promote": [1] } });
  const stopped = await loadSet(t, await standIn(t, app.routes), SET, [
    "--yes",
  ]);
  assert.match(
    stopped.last,
    /^STOPPED: POST \/v1\/boms\/\{id\}\/promote answered 409/,
  );
  assert.deepEqual(
    app.state.boms.map((b) => `${b.version} ${b.status}`),
    ["1 draft"],
  );

  const api = await standIn(t, app.routes);
  const done = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(done.last, "DONE", done.errors);
  assert.deepEqual(api.writes(), [
    "POST /v1/boms/{id}/promote",
    "POST /v1/boms",
    "POST /v1/boms/{id}/promote",
    ...RUNS,
    ...WITH_OTHERS,
    ...COUNT,
  ]);
  for (const line of [
    "Passed over licence DEMO-NPN-0001: it exists",
    "Passed over recipe ZN-100 (draft): it exists",
    "Made promotion ZN-100's recipe",
    "Made recipe KIT-3",
  ]) {
    assert.ok(done.output.split("\n").includes(line), line);
  }
  assert.deepEqual(
    app.state.boms.map((b) => `${b.version} ${b.status}`),
    ["1 active", "1 active"],
  );
});

test("a run stopped after DEMO-R1's release goes on to its output and its close, recording no output twice (W5)", async (t) => {
  const app = fakeApp({
    refuse: {
      "POST /v1/production-orders/{id}/output": [1],
      "POST /v1/production-orders/{id}/close": [1],
    },
  });
  const released = await loadSet(t, await standIn(t, app.routes), SET, [
    "--yes",
  ]);
  assert.match(
    released.last,
    /^STOPPED: POST \/v1\/production-orders\/\{id\}\/output answered 409/,
  );
  const r1 = () => app.state.runs.find((run) => run.reference === "DEMO-R1");
  assert.equal(r1().status, "released");
  assert.deepEqual(r1().outputs, []);

  // Its output recorded, then its close refused once.
  const output = await standIn(t, app.routes);
  const recorded = await loadSet(t, output, SET, ["--yes"]);
  assert.match(
    recorded.last,
    /^STOPPED: POST \/v1\/production-orders\/\{id\}\/close answered 409/,
  );
  assert.deepEqual(output.writes(), [
    "POST /v1/production-orders/{id}/output",
    "POST /v1/production-orders/{id}/close",
  ]);
  for (const line of [
    "Passed over run DEMO-R1 (released): it exists",
    "Made output DEMO-R1, 100 into lot ZN100-A, expiring 2028-07-08",
  ]) {
    assert.ok(recorded.output.split("\n").includes(line), line);
  }

  // Closed, its output not recorded again; then the other two runs.
  const api = await standIn(t, app.routes);
  const done = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(done.last, "DONE", done.errors);
  assert.deepEqual(api.writes(), [
    "POST /v1/production-orders/{id}/close",
    ...RUNS.slice(4),
    ...WITH_OTHERS,
    ...COUNT,
  ]);
  for (const line of [
    "Passed over run DEMO-R1 (released): it exists",
    "Passed over output DEMO-R1: it exists",
    "Made run close DEMO-R1",
  ]) {
    assert.ok(done.output.split("\n").includes(line), line);
  }
  assert.equal(
    app.state.runs.filter((run) => run.reference === "DEMO-R1").length,
    1,
  );
  assert.equal(r1().status, "completed");
  assert.deepEqual(
    r1().outputs.map((body) => `${body.quantity} ${body.lot.code}`),
    ["100 ZN100-A"],
  );
  assert.equal(r1().produced, 100);
});

test("a run stopped after DEMO-C1's hand-over goes on to its report, reporting nothing twice (W12)", async (t) => {
  const app = fakeApp({
    refuse: { "POST /v1/lent-records/{id}/report-sold": [1] },
  });
  const handed = await loadSet(t, await standIn(t, app.routes), SET, ["--yes"]);
  assert.match(
    handed.last,
    /^STOPPED: POST \/v1\/lent-records\/\{id\}\/report-sold answered 409/,
  );
  const c1 = () =>
    app.state.lent.find((record) => record.theirReference === "DEMO-C1");
  assert.equal(c1().status, "lent");
  assert.deepEqual(c1().sales, []);

  // Its report made; the record and its hand-over passed over.
  const api = await standIn(t, app.routes);
  const done = await loadSet(t, api, SET, ["--yes"]);
  assert.equal(done.last, "DONE", done.errors);
  assert.deepEqual(api.writes(), [
    "POST /v1/lent-records/{id}/report-sold",
    ...COUNT,
  ]);
  for (const line of [
    "Passed over consignment DEMO-C1 (lent): it exists",
    `Made report sold DEMO-C1 DEMO-C1-1, 4 VC-60 sold through ${TODAY}`,
  ]) {
    assert.ok(done.output.split("\n").includes(line), line);
  }
  assert.doesNotMatch(done.output, /^Made hand-over/m);

  // Run again, the report is found by its number, never sent twice.
  const again = await standIn(t, app.routes);
  const once = await loadSet(t, again, SET, ["--yes"]);
  assert.equal(once.last, "DONE", once.errors);
  assert.deepEqual(again.writes(), []);
  assert.match(
    once.output,
    /^Passed over report sold DEMO-C1 DEMO-C1-1: it exists$/m,
  );
  assert.equal(
    app.state.lent.filter((r) => r.kind === "consignment").length,
    1,
  );
  assert.deepEqual(
    c1().sales.map((sale) => sale.reportNumber),
    ["DEMO-C1-1"],
  );
  assert.equal(c1().lines[0].sold, 4);
});
