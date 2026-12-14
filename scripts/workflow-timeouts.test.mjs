/**
 * Every job of a workflow has a time limit of its own (ADR-089's amendment
 * of December 2026, R11; #889), on Node's own runner:
 *
 *     node --test scripts/
 *
 * Without one only GitHub's six hours ends a job that hangs, and on main a
 * later run waits behind one under way. Each limit, about twice the job's
 * longest time in main's last five green runs, is in its workflow with the
 * time measured; this holds only that each job has one, so a new job
 * cannot come without it.
 *
 * The workflows are read line by line, with no YAML package: a job is a key
 * one level under `jobs:`, and its limit a `timeout-minutes:` one level
 * under the job, where a step's own limit sits deeper.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const WORKFLOWS = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".github",
  "workflows",
);

/** The workflows left alone, each with its reason. */
const LEFT_ALONE = new Map([
  [
    "claude.yml",
    "it runs Claude: a pull request that changes it gets no review, " +
      "since the action runs only main's",
  ],
  [
    "claude-code-review.yml",
    "the review's own workflow: a pull request that changes it gets no " +
      "review, since the action runs only main's",
  ],
]);

/** Each job under `jobs:`, by its key, and whether it has a limit of its own. */
function jobLimits(text) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^jobs:\s*(#.*)?$/.test(line));
  const jobs = [];
  if (start === -1) return jobs;
  let jobIndent;
  let bodyIndent;
  for (const [index, line] of lines.entries()) {
    if (index <= start || /^\s*(#.*)?$/.test(line)) continue;
    const indent = line.length - line.trimStart().length;
    if (indent === 0) break;
    jobIndent ??= indent;
    if (indent === jobIndent) {
      const key = /^\s*([A-Za-z_][\w-]*):\s*(#.*)?$/.exec(line);
      if (!key) throw new Error(`line ${index + 1} is not a job: ${line}`);
      jobs.push({ job: key[1], limit: false });
      bodyIndent = undefined;
    } else if (indent > jobIndent) {
      bodyIndent ??= indent;
      if (indent === bodyIndent && /^\s*timeout-minutes:/.test(line)) {
        jobs.at(-1).limit = true;
      }
    } else {
      throw new Error(`line ${index + 1} is outside any job: ${line}`);
    }
  }
  return jobs;
}

test("every job of a workflow has a time limit of its own", () => {
  const files = readdirSync(WORKFLOWS).filter((file) => /\.ya?ml$/.test(file));
  const missing = [];
  for (const file of files) {
    if (LEFT_ALONE.has(file)) continue;
    const jobs = jobLimits(readFileSync(path.join(WORKFLOWS, file), "utf8"));
    assert.ok(jobs.length > 0, `${file}: no job read; has its shape changed?`);
    for (const { job, limit } of jobs) {
      if (!limit) missing.push(`${file}: ${job}`);
    }
  }
  assert.deepEqual(
    missing,
    [],
    "Each job needs timeout-minutes at the job's own level, about twice " +
      "its longest time in main's last five green runs " +
      '(docs/engineering.md, "Pull requests"). Without one:\n' +
      missing.join("\n"),
  );
});

test("a job's own limit is found, and a step's is not taken for it", () => {
  const workflow = `name: Fixture
on: push
jobs:
  # A comment at the jobs' level.
  with-limit:
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - run: echo
  step-limit-only: # a comment after the key
    runs-on: ubuntu-24.04
    steps:
      - run: |
          echo timeout-minutes: 5
        timeout-minutes: 5
  expression:
    timeout-minutes: \${{ inputs.big && 350 || 90 }}
    runs-on: ubuntu-24.04
`;
  assert.deepEqual(jobLimits(workflow), [
    { job: "with-limit", limit: true },
    { job: "step-limit-only", limit: false },
    { job: "expression", limit: true },
  ]);
});
