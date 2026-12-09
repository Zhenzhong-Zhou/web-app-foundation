/**
 * Tests for registry-retry.sh (#866), on Node's own runner:
 *
 *     node --test scripts/
 *
 * Each test runs the script with a stand-in npm first on PATH, which
 * answers each try with the next of the answers the test gives it, and the
 * waits made zero.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder, write } from "./git-fixture.mjs";

const SCRIPT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "registry-retry.sh",
);

/** npm, answering try n with the nth of $NPM_ANSWERS, counted in $NPM_TRIES. */
const STAND_IN = `#!${process.execPath}
const fs = require("node:fs");
const answers = JSON.parse(process.env.NPM_ANSWERS);
const tries = fs.existsSync(process.env.NPM_TRIES)
  ? Number(fs.readFileSync(process.env.NPM_TRIES, "utf8")) : 0;
fs.writeFileSync(process.env.NPM_TRIES, String(tries + 1));
const [status, output] = answers[tries];
(status === 0 ? process.stdout : process.stderr).write(output + "\\n");
process.exit(status);
`;

function run(t, answers) {
  const dir = folder(t, "registry-retry");
  write(dir, "bin/npm", STAND_IN);
  chmodSync(path.join(dir, "bin/npm"), 0o755);
  const tries = path.join(dir, "tries");
  const done = spawnSync(SCRIPT, ["npm", "audit", "signatures"], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${path.join(dir, "bin")}${path.delimiter}${process.env.PATH}`,
      NPM_ANSWERS: JSON.stringify(answers),
      NPM_TRIES: tries,
      REGISTRY_RETRY_WAITS: "0 0",
    },
  });
  return {
    status: done.status,
    output: done.stdout + done.stderr,
    tries: Number(readFileSync(tries, "utf8")),
  };
}

const FETCH_ERROR = [
  1,
  "npm error code FETCH_ERROR\nnpm error invalid json response body",
];
const PASSED = [0, "audited 900 packages: all signatures verified"];

test("one FETCH_ERROR then success: passes on the second try, with a warning", (t) => {
  const r = run(t, [FETCH_ERROR, PASSED]);
  assert.equal(r.status, 0);
  assert.equal(r.tries, 2);
  assert.match(
    r.output,
    /::warning::'npm audit signatures' passed on try 2 of 3, after the registry's passing error FETCH_ERROR\./,
  );
});

test("a failure with no passing error: fails on the first try, its output kept", (t) => {
  const wrong = [1, "npm error 1 package has an invalid registry signature"];
  const r = run(t, [wrong, PASSED]);
  assert.equal(r.status, 1);
  assert.equal(r.tries, 1);
  assert.match(r.output, /invalid registry signature/);
  assert.doesNotMatch(r.output, /trying again|::warning::|::error::/);
});

test("three passing errors: fails after three tries, with the error line", (t) => {
  const r = run(t, [
    FETCH_ERROR,
    [1, "npm error code ECONNRESET"],
    FETCH_ERROR,
  ]);
  assert.equal(r.status, 1);
  assert.equal(r.tries, 3);
  assert.match(
    r.output,
    /::error::'npm audit signatures' failed 3 times on the registry's passing error FETCH_ERROR: the registry did not answer, no package was found wrong, and the job can be re-run\./,
  );
});

test("an E503 then success: passes on the second try", (t) => {
  const r = run(t, [
    [1, "npm error code E503\nnpm error 503 Service Unavailable"],
    PASSED,
  ]);
  assert.equal(r.status, 0);
  assert.equal(r.tries, 2);
  assert.match(r.output, /passing error E503\./);
});

test("a success at once: one try, its output alone", (t) => {
  const r = run(t, [PASSED]);
  assert.equal(r.status, 0);
  assert.equal(r.tries, 1);
  assert.equal(r.output, `${PASSED[1]}\n`);
});
