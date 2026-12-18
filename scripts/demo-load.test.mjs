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
 * time; and, in place of the set's writes, a fill that reads the places
 * and makes each one missing. One test runs the file itself, as node
 * would, with the password on standard input.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder, write } from "./git-fixture.mjs";
import { PER_MINUTE, USAGE, neverCalled, run } from "./demo-load.mjs";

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
      organization: { id: "o1", name, timeZone: "America/Vancouver" },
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
      await make("place", code, "POST", "/v1/locations", { body: { code } });
    }
  }
}

/**
 * The stand-in API, answering each route from the answers given: one
 * answer, or a list taken in turn, its last kept; `{ text }` answers
 * with text that is not JSON, and `{ drop: true }` drops the connection. Under prefix, as a site puts it under /api.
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
    requests.push({ route, url: req.url, headers: req.headers, text });

    const times = asked.get(route) ?? 0;
    asked.set(route, times + 1);
    const given = routes[route];
    let answer = Array.isArray(given)
      ? given[Math.min(times, given.length - 1)]
      : given;
    if (!url.pathname.startsWith(prefix) || !answer) {
      answer = { status: 404, body: { message: `No ${route} here.` } };
    } else if (route !== SIGN_IN && !req.headers.cookie?.includes(COOKIE)) {
      answer = { status: 401, body: { message: "Sign in first." } };
    } else if (req.method !== "GET" && !req.headers["x-requested-with"]) {
      answer = { status: 403, body: { message: "Missing x-requested-with." } };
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

/** The script, run in this process with the arguments given as they are. */
async function runWith(argv, { input = `${PASSWORD}\n`, fill = places } = {}) {
  const out = [];
  const err = [];
  const time = clock();
  const code = await run(argv, {
    stdin: Readable.from([input]),
    stdout: { write: (text) => out.push(text) },
    stderr: { write: (text) => err.push(text) },
    clock: time,
    fill,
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
