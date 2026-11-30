/**
 * Tests for the lint both sides run, `npm run lint:ci` in client/ and in
 * server/ (ADR-095, R17): lint fails on a warning, so a rule left at "warn"
 * is a failure, never a line nobody reads. On Node's own runner, since
 * scripts/ sits outside both packages, so neither one's Vitest would find
 * them.
 *
 *     node --test scripts/
 *
 * The script's own arguments run in each folder's ESLint, on a planted
 * warning in a folder of its own, so the proof is that the script fails,
 * not that its text holds a flag. The second test holds verify.sh and CI to
 * the script: a line that ran eslint itself would lint without it.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder, write } from "./git-fixture.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

/** A rule at "warn", which an ESLint run passes on unless told to fail. */
const CONFIG =
  "export default [{ files: ['**/*.js'], rules: { 'no-console': 'warn' } }];\n";

/** The script's arguments, with the file in place of its folder, `.`. */
function lintCiArguments(area) {
  const script = JSON.parse(read(`${area}/package.json`)).scripts["lint:ci"];
  const [eslint, ...args] = script.split(/\s+/);
  assert.equal(eslint, "eslint", `${area}'s lint:ci runs ESLint`);
  return args.map((arg) => (arg === "." ? "planted.js" : arg));
}

function lint(t, area, args, code) {
  const cwd = folder(t, `lint-ci-${area}`);
  write(cwd, "eslint.config.mjs", CONFIG);
  write(cwd, "planted.js", code);
  return spawnSync(
    path.join(ROOT, area, "node_modules", ".bin", "eslint"),
    args,
    { cwd, encoding: "utf8" },
  );
}

for (const area of ["client", "server"]) {
  test(`${area}'s lint:ci fails on a warning, and passes on none`, (t) => {
    const args = lintCiArguments(area);

    const warned = lint(t, area, args, "console.log(1);\n");
    assert.equal(warned.status, 1, warned.stdout + warned.stderr);
    assert.match(warned.stdout, /1 warning/);

    const clean = lint(t, area, args, "export const one = 1;\n");
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);

    // The control: the same warning, without the script's flag, passes. It
    // is that flag, and nothing in this folder's config, that fails it.
    const without = lint(t, area, ["planted.js"], "console.log(1);\n");
    assert.equal(without.status, 0, without.stdout + without.stderr);
  });
}

test("verify.sh, CI and each package's verify run the script, never eslint themselves", () => {
  // Every caller goes through `npm run lint:ci`, so the flag in the script
  // is the one they all lint with.
  assert.match(read("scripts/verify.sh"), /cd server && .*npm run lint:ci/);
  const ci = read(".github/workflows/ci.yml");
  assert.equal(ci.match(/^\s*- run: npm run lint:ci$/gm)?.length, 2);
  for (const area of ["client", "server"]) {
    const { verify } = JSON.parse(read(`${area}/package.json`)).scripts;
    assert.match(verify, /npm run lint:ci/);
    assert.doesNotMatch(verify, /\beslint\b/);
  }
  assert.doesNotMatch(read("scripts/verify.sh"), /^[^#\n]*\beslint\b/m);
  assert.doesNotMatch(ci, /^[^#\n]*\beslint\b/m);
});
