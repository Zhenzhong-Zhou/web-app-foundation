/**
 * Tests for restore.sh and check-files-backup.sh's connection to the
 * database (#744), on Node's own runner, as backup.test.mjs is:
 *
 *     node --test scripts/
 *
 * Each script runs with stand-ins first on the PATH, so no database, key or
 * bucket is needed: pg_restore says it is version 18, age passes the backup
 * through, and psql and pg_restore each add their PGSSLMODE and
 * PGSSLROOTCERT to tls.log, then answer as a test says. Through /bin/bash,
 * the Mac's 3.2 where the tests run on a Mac.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { folder } from "./git-fixture.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** psql's answers: no tables before the restore, one organization and one migration after. */
const ANSWERS = `case "$*" in
  *information_schema*) echo 0 ;;
  *to_regclass*) echo f ;;
  *) echo 1 ;;
esac`;

/** What psql says when the server's certificate cannot be checked. */
const UNCHECKED = `echo 'psql: error: SSL error: certificate verify failed' >&2
exit 2`;

/**
 * One run of `script` against `url`, with psql running `psql`. The run,
 * with every command's TLS settings in the order they ran, and whether
 * pg_restore ran.
 */
function run(t, script, url, { psql = ANSWERS, env = {}, checksum } = {}) {
  const bin = folder(t, "restore-bin");
  const tls = path.join(bin, "tls.log");
  const restored = path.join(bin, "pg_restore.ran");
  // Each command's name, PGSSLMODE and PGSSLROOTCERT, "unset" for one not set.
  const record = (name) =>
    `printf '%s %s %s\\n' ${name} "\${PGSSLMODE-unset}" "\${PGSSLROOTCERT-unset}" >> '${tls}'`;
  const standIn = (name, body) =>
    writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, {
      mode: 0o755,
    });
  const version = (name) =>
    `[ "$1" = --version ] && echo "${name} (PostgreSQL) 18.0" && exit 0`;
  standIn("psql", `${version("psql")}\n${record("psql")}\n${psql}`);
  standIn(
    "pg_restore",
    `${version("pg_restore")}\n${record("pg_restore")}\ntouch '${restored}'\ncat >/dev/null`,
  );
  standIn("age", "cat");
  standIn("aws", "exit 0");

  const backups = folder(t, "restore-backups");
  const backup = path.join(backups, "test-20261130T100000Z.dump.age");
  writeFileSync(backup, "dump");
  const digest = checksum ?? createHash("sha256").update("dump").digest("hex");
  writeFileSync(`${backup}.sha256`, `${digest}  ${path.basename(backup)}\n`);

  // The run sees only the TLS settings a test gives, never this shell's.
  const inherited = { ...process.env };
  for (const name of ["PGSSLMODE", "PGSSLROOTCERT", "RESTORE_PGSSLMODE"]) {
    delete inherited[name];
  }
  const args = script === "restore.sh" ? [backup, url] : [url];
  const result = spawnSync("/bin/bash", [path.join(HERE, script), ...args], {
    encoding: "utf8",
    env: {
      ...inherited,
      ...env,
      PATH: [bin, process.env.PATH].join(path.delimiter),
      BACKUP_AGE_IDENTITY: "AGE-SECRET-KEY-TEST",
      BACKUP_BUCKET: "backups",
      BACKUP_S3_REGION: "auto",
      BACKUP_S3_ACCESS_KEY_ID: "id",
      BACKUP_S3_SECRET_ACCESS_KEY: "secret",
    },
  });
  return {
    ...result,
    tls: existsSync(tls) ? readFileSync(tls, "utf8").trim().split("\n") : [],
    restored: existsSync(restored),
  };
}

const LOCAL = "postgresql://postgres@localhost:5432/scratch";
const REMOTE = "postgresql://owner@db.example.com:5432/production";
/** The typed name restore.sh asks for before a host not on this machine. */
const CONFIRMED = { RESTORE_CONFIRM: "production" };

/** Every command restore.sh runs, each with the same `mode` and `root`. */
const restoreRan = (mode, root) =>
  ["psql", "pg_restore", "psql", "psql"].map((c) => `${c} ${mode} ${root}`);

test("restore.sh: a database not on this machine has its certificate and name checked, against the system's own authorities", (t) => {
  const result = run(t, "restore.sh", REMOTE, { env: CONFIRMED });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, restoreRan("verify-full", "system"));
});

test("restore.sh: a database on this machine is restored as before, prefer", (t) => {
  const result = run(t, "restore.sh", LOCAL);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, restoreRan("prefer", "unset"));
});

test("restore.sh: RESTORE_PGSSLMODE, when set, is used as it is, with no root certificate beside it", (t) => {
  const result = run(t, "restore.sh", REMOTE, {
    env: { ...CONFIRMED, RESTORE_PGSSLMODE: "disable" },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, restoreRan("disable", "unset"));
});

test("restore.sh: a PGSSLROOTCERT already given is kept, for a host a public authority did not sign", (t) => {
  const result = run(t, "restore.sh", REMOTE, {
    env: { ...CONFIRMED, PGSSLROOTCERT: "/etc/ssl/own-ca.pem" },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    result.tls,
    restoreRan("verify-full", "/etc/ssl/own-ca.pem"),
  );
});

test("restore.sh: a certificate that cannot be checked stops it before anything is restored, in the client's own words", (t) => {
  const result = run(t, "restore.sh", REMOTE, {
    env: CONFIRMED,
    psql: UNCHECKED,
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /certificate verify failed/);
  assert.equal(result.restored, false);
  assert.deepEqual(result.tls, ["psql verify-full system"]);
});

test("restore.sh: the checksum and the typed name are still refused first, before any connection", (t) => {
  const damaged = run(t, "restore.sh", REMOTE, {
    env: CONFIRMED,
    checksum: "0".repeat(64),
  });
  assert.notEqual(damaged.status, 0);
  assert.match(damaged.stderr, /checksum mismatch/);
  assert.deepEqual(damaged.tls, []);

  const untyped = run(t, "restore.sh", REMOTE);
  assert.notEqual(untyped.status, 0);
  assert.match(untyped.stderr, /Set RESTORE_CONFIRM=production/);
  assert.deepEqual(untyped.tls, []);
});

test("restore.sh: the code's migrations are counted in plain digits, also where colour is forced, as in a terminal", (t) => {
  const result = run(t, "restore.sh", LOCAL, { env: { FORCE_COLOR: "1" } });

  assert.equal(result.status, 0, result.stderr);
});

test("check-files-backup.sh: a database not on this machine has its certificate and name checked, against the system's own authorities", (t) => {
  const result = run(t, "check-files-backup.sh", REMOTE);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, ["psql verify-full system"]);
});

test("check-files-backup.sh: a database on this machine is read with prefer", (t) => {
  const result = run(t, "check-files-backup.sh", LOCAL);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, ["psql prefer unset"]);
});

test("check-files-backup.sh: RESTORE_PGSSLMODE, when set, is used as it is, with no root certificate beside it", (t) => {
  const result = run(t, "check-files-backup.sh", REMOTE, {
    env: { RESTORE_PGSSLMODE: "disable" },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, ["psql disable unset"]);
});

test("check-files-backup.sh: a PGSSLROOTCERT already given is kept", (t) => {
  const result = run(t, "check-files-backup.sh", REMOTE, {
    env: { PGSSLROOTCERT: "/etc/ssl/own-ca.pem" },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.tls, ["psql verify-full /etc/ssl/own-ca.pem"]);
});

test("check-files-backup.sh: a certificate that cannot be checked stops it, in the client's own words", (t) => {
  const result = run(t, "check-files-backup.sh", REMOTE, { psql: UNCHECKED });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /certificate verify failed/);
  assert.deepEqual(result.tls, ["psql verify-full system"]);
});
