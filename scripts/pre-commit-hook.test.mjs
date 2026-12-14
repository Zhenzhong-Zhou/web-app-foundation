/**
 * Tests for the pre-commit hook, scripts/hooks/pre-commit, which refuses a
 * commit until a verify passes (ADR-089's amendment of December 2026), on
 * Node's own runner, as the other tests of scripts/:
 *
 *     node --test scripts/
 *
 * Each test commits in a temporary repository whose core.hooksPath is a
 * folder holding a copy of the hook, after leaving the note verify.sh
 * writes at `git rev-parse --git-path verify-last`, or none. git runs the
 * hook by its #!/bin/sh line: the Mac's sh here, dash on CI.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder, git, repository } from "./git-fixture.mjs";

const HOOK = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "hooks/pre-commit",
);

/** A repository with one commit, its hooks a copy of the pre-commit hook. */
function hooked(t) {
  const hooks = folder(t, "hooks");
  copyFileSync(HOOK, path.join(hooks, "pre-commit"));
  chmodSync(path.join(hooks, "pre-commit"), 0o755);
  const root = repository(t, "pre-commit", { "README.md": "Start.\n" });
  git(root, "config", "core.hooksPath", hooks);
  git(root, "add", ".");
  git(root, "commit", "--quiet", "-m", "Start");
  return root;
}

/** The note verify.sh leaves, written where it writes it. */
function leave(root, text) {
  const note = git(root, "rev-parse", "--git-path", "verify-last").trim();
  writeFileSync(path.join(root, note), text);
}

/** A note as verify.sh writes one, of a --quick run by `pid`. */
const NOTE = (status, pid = process.pid) =>
  [
    `status=${status}`,
    "mode=quick",
    "started=2026-12-12 14:05",
    ...(status === "running" ? [] : ["ended=2026-12-12 14:09"]),
    "commit=abc1234",
    `pid=${pid}`,
    "",
  ].join("\n");

/** A process that has ended: its pid names no process. */
const GONE = spawnSync("true").pid;

/**
 * `git commit` with its arguments, as the fixture's git runs it, but
 * returning the run, refused or not, with the commits on HEAD after it.
 */
function commit(root, ...args) {
  const run = spawnSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--quiet",
      ...args,
    ],
    { cwd: root, encoding: "utf8" },
  );
  const subjects = git(root, "log", "--format=%s").trimEnd().split("\n");
  return { ...run, subjects };
}

/** The last two of a refusal's three lines, whatever happened. */
const AGAIN_AND_RULE =
  /\nRun scripts\/verify\.sh again, in the mode this commit needs, until it passes\.\nThe rule: docs\/engineering\.md, "Commits"\.\n$/;

test("with no note, as in a fresh clone, a commit goes through, saying nothing", (t) => {
  const root = hooked(t);
  const run = commit(root, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, "");
  assert.deepEqual(run.subjects, ["Change", "Start"]);
});

test("after a verify that failed, a commit is refused, exit 1, naming the run, its time and commit, and saying to run verify again", (t) => {
  const root = hooked(t);
  leave(root, NOTE("failed"));
  const run = commit(root, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 1, run.stderr);
  assert.match(
    run.stderr,
    /^Refused: the last verify, scripts\/verify\.sh --quick, failed \(2026-12-12 14:09, on abc1234\)\.\n/,
  );
  assert.match(run.stderr, AGAIN_AND_RULE);
  assert.equal(run.stderr.trimEnd().split("\n").length, 3, run.stderr);
  assert.doesNotMatch(run.stderr, /no-verify|hooksPath/);
  assert.deepEqual(run.subjects, ["Start"]);
});

test("after a verify that passed, a commit goes through, saying nothing", (t) => {
  const root = hooked(t);
  leave(root, NOTE("passed"));
  const run = commit(root, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, "");
  assert.deepEqual(run.subjects, ["Change", "Start"]);
});

test("while a verify runs, its process alive, a commit is refused as still running", (t) => {
  const root = hooked(t);
  leave(root, NOTE("running"));
  const run = commit(root, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 1, run.stderr);
  assert.match(
    run.stderr,
    /^Refused: a verify, scripts\/verify\.sh --quick, is still running \(since 2026-12-12 14:05, on abc1234\)\.\nLet it end; if it fails, run it again, in the mode this commit needs, until it passes\.\n/,
  );
  assert.deepEqual(run.subjects, ["Start"]);
});

test("a note that says running, its process gone, is refused as a verify cut off", (t) => {
  const root = hooked(t);
  leave(root, NOTE("running", GONE));
  const run = commit(root, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 1, run.stderr);
  assert.match(
    run.stderr,
    /^Refused: the last verify, scripts\/verify\.sh --quick, was cut off \(started 2026-12-12 14:05, on abc1234\)\.\n/,
  );
  assert.match(run.stderr, AGAIN_AND_RULE);
  assert.deepEqual(run.subjects, ["Start"]);
});

test("a note of rubbish is refused, as one that cannot be read and that a verify writes again", (t) => {
  const root = hooked(t);
  leave(root, "{ half a note\n");
  const run = commit(root, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 1, run.stderr);
  assert.match(
    run.stderr,
    /^Refused: the note of the last verify, \.git\/verify-last, cannot be read\.\nRun scripts\/verify\.sh again, in the mode this commit needs, until it passes\. It writes the note again\.\n/,
  );
  assert.deepEqual(run.subjects, ["Start"]);
});

test("git commit --amend is refused after a verify that failed, as a new commit is", (t) => {
  const root = hooked(t);
  leave(root, NOTE("failed"));
  const run = commit(root, "--amend", "-m", "Amended");

  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /^Refused: the last verify, /);
  assert.deepEqual(run.subjects, ["Start"]);
});

test("a second working folder is not refused by the first one's failed note: each has its own", (t) => {
  const root = hooked(t);
  leave(root, NOTE("failed"));
  const other = path.join(folder(t, "worktree"), "other");
  git(root, "worktree", "add", "--quiet", "-b", "other", other);
  const run = commit(other, "--allow-empty", "-m", "Change");

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.subjects, ["Change", "Start"]);
  // The first folder's note still holds there.
  assert.equal(commit(root, "--allow-empty", "-m", "Change").status, 1);
});
