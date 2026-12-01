/**
 * Tests for backup.sh, on Node's own runner: scripts/ sits outside both
 * packages, so neither one's Vitest would find them.
 *
 *     node --test scripts/
 *
 * The script runs with stand-ins first on the PATH, so no database and no
 * key are needed: pg_dump says it is version 18 and writes 20,000 bytes,
 * age passes them through, and psql writes its arguments to psql.log, then
 * answers the sizes, or fails, as a test says. It runs through /bin/bash,
 * the Mac's 3.2 where the tests run on a Mac, so anything newer than 3.2
 * fails here.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder, write } from "./git-fixture.mjs";

const SCRIPT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "backup.sh",
);

/** The sizes as pg_size_pretty gives them, the dump's then the database's. */
const SIZES = "echo '20 kB|30 MB'";

/** What psql says when the database cannot be reached. */
const UNREACHABLE = 'echo "psql: error: connection refused" >&2\nexit 2';

/**
 * One local backup into a folder holding `previous`, when given, with psql
 * running `psql`, or with no stand-in for it when `psql` is null and only
 * the system's own folders after the stand-ins on the PATH. The run, with
 * the summary it wrote and psql's arguments.
 */
function backUp(t, { previous, psql = SIZES, env = {} } = {}) {
  const bin = folder(t, "backup-bin");
  const log = path.join(bin, "psql.log");
  const tls = (name) => path.join(bin, `${name}.tls`);
  // Each command's PGSSLMODE and PGSSLROOTCERT, "unset" for one not set.
  const recordTls = (name) =>
    `printf '%s\\n' "\${PGSSLMODE-unset}" "\${PGSSLROOTCERT-unset}" > '${tls(name)}'`;
  const standIn = (name, body) =>
    writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, {
      mode: 0o755,
    });
  standIn(
    "pg_dump",
    `[ "$1" = --version ] && echo "pg_dump (PostgreSQL) 18.0" && exit 0\n${recordTls("pg_dump")}\nhead -c 20000 /dev/zero`,
  );
  standIn("age", "cat");
  if (psql !== null) {
    standIn(
      "psql",
      `printf '%s\\n' "$@" > '${log}'\n${recordTls("psql")}\n${psql}`,
    );
  }
  // The run sees only the TLS settings a test gives, never this shell's.
  const inherited = { ...process.env };
  for (const name of ["PGSSLMODE", "PGSSLROOTCERT", "BACKUP_PGSSLMODE"]) {
    delete inherited[name];
  }

  const backups = folder(t, "backups");
  if (previous) write(backups, previous.file, "x".repeat(previous.bytes));
  const summary = path.join(backups, "summary.md");
  const run = spawnSync("/bin/bash", [SCRIPT], {
    encoding: "utf8",
    env: {
      ...inherited,
      ...env,
      PATH: [
        bin,
        ...(psql === null ? ["/usr/bin", "/bin"] : [process.env.PATH]),
      ].join(path.delimiter),
      BACKUP_DATABASE_URL: "postgresql://backup@localhost:5432/foundation",
      BACKUP_AGE_RECIPIENT: "age1test",
      BACKUP_ENVIRONMENT: "test",
      BACKUP_DESTINATION: "local",
      BACKUP_DIR: backups,
      GITHUB_STEP_SUMMARY: summary,
    },
  });
  const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
  return {
    ...run,
    summary: read(summary),
    psql: read(log),
    tls: { pg_dump: read(tls("pg_dump")), psql: read(tls("psql")) },
  };
}

/** What each command recorded: its PGSSLMODE, then its PGSSLROOTCERT. */
const both = (mode, root) => {
  const recorded = `${mode}\n${root}\n`;
  return { pg_dump: recorded, psql: recorded };
};

/** The summary's table, its one row given. */
const table = (row) =>
  `### Backup\n\n| Backup | Dump | Database |\n|---|---|---|\n${row}\n`;

/** The backup's file name, from the path the run printed. */
const nameOf = (run) => path.basename(run.stdout.trimEnd());

test("a size change over 50% is a warning on stderr, and stdout is the backup's path alone, which the workflow reads", (t) => {
  const run = backUp(t, {
    previous: {
      file: "test/2026/10/29/test-20261029T100000Z.dump.age",
      bytes: 1000,
    },
  });

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^[^\n]+\/test-\d{8}T\d{6}Z\.dump\.age\n$/);
  assert.ok(existsSync(run.stdout.trimEnd()), run.stdout);
  assert.match(
    run.stderr,
    /^::warning::Backup size changed 1900% \(1000 → 20000 bytes\)\. Check before trusting it\.$/m,
  );
});

test("the run's summary is one row: the backup's name, the dump's size and the database's, as pg_size_pretty gives them", (t) => {
  const run = backUp(t);

  assert.equal(run.status, 0, run.stderr);
  assert.match(nameOf(run), /^test-\d{8}T\d{6}Z\.dump\.age$/);
  assert.equal(run.summary, table(`| ${nameOf(run)} | 20 kB | 30 MB |`));
  assert.match(
    run.psql,
    /^select pg_size_pretty\(20000::bigint\), pg_size_pretty\(pg_database_size\(current_database\(\)\)\)$/m,
  );
});

// A Mac's system folders hold no psql. GitHub's Ubuntu runner's do, and
// its psql finds no database to read, so the outcome is the same there.
test("without psql, the backup is kept, the database's size 'not read'", (t) => {
  const run = backUp(t, { psql: null });

  assert.equal(run.status, 0, run.stderr);
  assert.ok(existsSync(run.stdout.trimEnd()), run.stdout);
  assert.equal(
    run.summary,
    table(`| ${nameOf(run)} | 20000 bytes | not read |`),
  );
});

test("a database's size psql cannot read is a warning and 'not read' in the summary, and the backup is kept", (t) => {
  const run = backUp(t, { psql: UNREACHABLE });

  assert.equal(run.status, 0, run.stderr);
  assert.ok(existsSync(run.stdout.trimEnd()), run.stdout);
  assert.equal(
    run.summary,
    table(`| ${nameOf(run)} | 20000 bytes | not read |`),
  );
  assert.match(
    run.stderr,
    /^::warning::The database's size could not be read; the backup is stored\.$/m,
  );
});

// #742: `require` encrypts and checks no certificate, so the password and
// the dump could go to whichever server answers.
test("unset, BACKUP_PGSSLMODE leaves pg_dump and psql checking the server's certificate and name, against the system's own authorities", (t) => {
  const run = backUp(t);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.tls, both("verify-full", "system"));
});

test("BACKUP_PGSSLMODE, when set, is used as it is, and the script sets no root certificate beside it", (t) => {
  const run = backUp(t, { env: { BACKUP_PGSSLMODE: "disable" } });

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.tls, both("disable", "unset"));
});

test("a PGSSLROOTCERT already given is kept, for a server a public authority did not sign", (t) => {
  const run = backUp(t, { env: { PGSSLROOTCERT: "/etc/ssl/own-ca.pem" } });

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.tls, both("verify-full", "/etc/ssl/own-ca.pem"));
});
