# Backups and restores (ADR-053)

How production is backed up, how to set it up once, and how to bring it back.
Commands are run from the repository root unless a step says otherwise.

**Never paste a database URL, a password or the private key into a chat, an
issue or a commit.** If one leaks, change it (sections 1 and 6).

## What runs by itself

| What            | When                                                                                       | Where to look                                  |
|-----------------|--------------------------------------------------------------------------------------------|------------------------------------------------|
| Backup          | 10:07 UTC daily (3:07am Vancouver): the database, then the files                           | Actions → **Backup**, the run's summary        |
| Freshness check | 16:37 UTC daily: fails if the newest backup is over 26 hours old                           | Actions → **Backup**                           |
| Restore drill   | 11:07 UTC on the 1st: restores the newest backup, times it, checks every file has its copy | Actions → **Restore drill**, the run's summary |

These are the times each `cron` line is set for, off the hour and the half
hour, when GitHub's scheduler is busiest. GitHub can still start a run hours
later, so they are not yet the hours the runs really start (#723). From 3 to
8 December 2026 none was dropped and each started 2 to 14 hours late; two
backups were 29 hours 5 minutes apart, so the data that may be lost has
reached 29 hours, past ADR-053's 24. A backup by hand before anything risky
closes the gap (section 2).

The drill restores the newest backup, so a drill meant to prove a deploy
(a new Postgres extension, a new kind of migration) needs a backup taken
after that deploy: wait for the next Backup, or run it by hand, then the
drill. Drill #4 restored the first dump holding `btree_gin` this way, on
4 November 2026.

A failed scheduled run emails the person who last changed the workflow file.
GitHub pauses scheduled workflows after 60 days with no activity in the
repository; the freshness check then stops too, so after a long quiet spell,
open Actions and re-enable them.

Where backups go is the repository variable `BACKUP_DESTINATION`:

- **unset or `artifact`**: kept as Actions artifacts for 30 days. For
  testing. The repository is public, so anyone signed in to GitHub can
  download them; they are encrypted, so they can read only the size and time.
- **`s3`**: an S3-compatible bucket at another provider, in Canada, with
  object lock. Required before real customers' data.

## 1. One-time setup

### The key pair

On your Mac:

```bash
brew install age
age-keygen -pq=false -o ~/foundation-backup-key.txt
```

- **A classic key, for now.** `age` 1.4.0 and newer make a post-quantum
  pair unless told `-pq=false`, and the workflows install Ubuntu's `age`,
  which cannot lock to one: a backup to such a key fails with
  "age-plugin-pq not found" (15 December 2026). An `age` before 1.3.0
  does not know the flag: leave it out there, since it makes only the
  classic kind. The move to a post-quantum key, once the workflows
  install an `age` of 1.3 or newer, is tracked in [#869].
- Copy the whole file into your password manager as a secure note, and
  print one copy. GitHub's secret can never be read back, so these are the
  only copies a person can use; losing them all means every backup is
  unreadable.
- The line `# public key: age1…` is the public key. It can only lock.
  Write it in "The key in use", below.
- **Try every copy on a backup the day it is made** (section 3). On 15
  December 2026 the file kept since setup was found never to have been
  the key the backups were locked to: only GitHub's secret opened them.

### The key in use

| Since            | Public key                                                       |
|------------------|------------------------------------------------------------------|
| 15 December 2026 | `age1rj8lha0p2g05krnltfy4jhytsxvyygt2uds3nhw5ktdjmjmek44qaet8ss` |

A copy of the private key is the right one when `age-keygen -y <copy>`
prints this line. It is not a secret.

### GitHub secrets

Repository → Settings → Secrets and variables → Actions → New repository
secret:

| Secret                 | Value                                                 |
|------------------------|-------------------------------------------------------|
| `BACKUP_DATABASE_URL`  | The database's **External** URL from the host         |
| `BACKUP_AGE_RECIPIENT` | The public key, `age1…`                               |
| `BACKUP_AGE_IDENTITY`  | The private key: the line starting `AGE-SECRET-KEY-1` |

For `s3`, also `BACKUP_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_ENDPOINT`
(empty for AWS), the backup job's login `BACKUP_S3_ACCESS_KEY_ID` and
`BACKUP_S3_SECRET_ACCESS_KEY` (Object Read & Write: R2 has no write-only
key, ADR-053), and the read-only login the drill uses,
`BACKUP_S3_READ_ACCESS_KEY_ID` and `BACKUP_S3_READ_SECRET_ACCESS_KEY`. Then
Settings → Variables: `BACKUP_DESTINATION` = `s3`.

For files (ADR-059), the files bucket's read-only token `waf-files-backup-read`
as `BACKUP_FILES_S3_ACCESS_KEY_ID` and `BACKUP_FILES_S3_SECRET_ACCESS_KEY`. The
variable `BACKUP_FILES_BUCKET` names the bucket, `waf-files` when unset.

### The bucket (for `s3`)

At creation, because some settings cannot be added later: a Canadian region,
block all public access, versioning on, object lock on. Then default
retention: Compliance mode, 30 days. Lifecycle rules: expire
`production/daily/` after 31 days and `production/monthly/` after 366 days.
Two logins: one that can only `PutObject` and `ListBucket`, one that can only
`GetObject` and `ListBucket`.

For files (ADR-059), on the same bucket: a bucket lock on `files/` for 30
days, and a lifecycle rule deleting `files/` objects 31 days after upload,
one day after the lock ends. The nightly copy writes again whatever is
still live.

On R2 the retention is bucket lock rules, not object lock (ADR-053's
amendments): one for `production/`, 30 days, and since 9 December 2026 one
for `production/monthly/`, 365 days, since the monthly copies are kept 366
days and were locked for 30. Section 7 lists every rule as it stands, and
how to read them.

## 2. Take a backup now

Actions → **Backup** → Run workflow. Green, and with `artifact`, the run
lists `backup-production-<time>`.

From a Mac instead, with the server's own major of the Postgres tools,
first on `PATH` for the shell (`libpq` follows the newest major: 19 on 15
December 2026):

```bash
brew install postgresql@18
export PATH="$(brew --prefix postgresql@18)/bin:$PATH"
read -s "BACKUP_DATABASE_URL?Paste the External URL once, then Enter: "; echo
export BACKUP_DATABASE_URL
export BACKUP_AGE_RECIPIENT=$(age-keygen -y ~/foundation-backup-key.txt)
BACKUP_DIR=~/foundation-backups scripts/backup.sh
```

## 3. Practise a restore on your Mac

Into the local Docker database, never production. About 10 minutes
the first time; the restore itself took 1 second on 15 December 2026.

**What it needs:**

- The Postgres tools of the server's major, as in section 2: `brew
  install postgresql@18`. A `pg_restore` newer than the server it
  restores into can send a setting that server does not know, and
  `restore.sh` stops on the first error.
- `brew install age awscli`.
- A copy of the private key: the file, or the password manager's note
  saved to a file only you can read.
- **A read-only login made for this restore.** The drill's lives only in
  GitHub's secrets, which never show it again. In Cloudflare: R2 →
  Manage API tokens → Create Account API token: *Object Read only*, the
  `waf-backups` bucket alone, a TTL of one day. Copy its Access Key ID
  and Secret Access Key, shown once, and delete the token afterwards.
- The bucket's endpoint: R2 → `waf-backups` → Settings → S3 API, the
  address **without** `/waf-backups` at its end.

```bash
export PATH="$(brew --prefix postgresql@18)/bin:$PATH"
docker compose up -d postgres
docker compose exec postgres createdb -U app foundation_restore

read -r "BACKUP_S3_ACCESS_KEY_ID?The day's read-only key id: "
read -rs "BACKUP_S3_SECRET_ACCESS_KEY?Its secret: "; echo
export BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY
BACKUP_DESTINATION=s3 BACKUP_BUCKET=waf-backups BACKUP_S3_REGION=auto \
  BACKUP_S3_ENDPOINT=https://<account id>.r2.cloudflarestorage.com \
  scripts/backup-latest.sh --download /tmp/drill
BACKUP_AGE_IDENTITY_FILE=~/foundation-backup-key.txt \
  scripts/restore.sh /tmp/drill/<name>.dump.age \
  "postgresql://app:<local password>@localhost:5432/foundation_restore"

docker compose exec postgres dropdb -U app foundation_restore
rm -rf /tmp/drill
```

The local password is `POSTGRES_PASSWORD` in `.env`, `change_me_locally`
when unset. A key that is not the backups' fails at the restore with
"no identity matched any of the recipients": compare its public half with
"The key in use". For a backup taken on this Mac, drop the `s3` settings:
`BACKUP_DIR=~/foundation-backups scripts/backup-latest.sh --download
/tmp/drill`. To practise with a backup kept as an artifact, download it
from the Backup run's page and unzip it; the `.sha256` comes with it.

`restore.sh` checks the file's checksum, refuses a database that already has
tables, stops on the first error, then checks that organizations came back
and that the migrations match the code. A script that also compares four
counts with the live site as of the backup's time, and times the whole,
is [#869]'s.

### The log of restores by hand

The monthly drill's runs are its log. A restore by hand gets a row here,
in the same pull request as whatever it found:

| Date             | Where | Backup                                 | Its age      | Download to last count | Result                                             |
|------------------|-------|----------------------------------------|--------------|------------------------|----------------------------------------------------|
| 15 December 2026 | Mac   | `production-20261215T162626Z.dump.age` | about 1 hour | about 1 minute         | Four counts matched the live site as of the backup |

## 4. The three kinds of restore

For a database not on this machine, `restore.sh` and
`check-files-backup.sh` check its certificate and name against the system's
own authorities, and stop before anything is restored or read when they
cannot (#744). When a new host's certificate is not signed by a public
authority, set `PGSSLROOTCERT=<that host's CA file>` for the run. Only as a
last resort, `RESTORE_PGSSLMODE=require` connects without the check: the
password and every organization's rows then go to whichever server answers.

### The host is gone

1. Create an empty Postgres 18 database anywhere.
2. Fetch the newest backup: `scripts/backup-latest.sh --download /tmp/restore`
   (or download the artifact).
3. Restore. The target is not on this machine, so type its name:

   ```bash
   RESTORE_CONFIRM=<database name> BACKUP_AGE_IDENTITY_FILE=~/foundation-backup-key.txt \
     scripts/restore.sh /tmp/restore/<name>.dump.age "<new database URL>"
   ```

4. Point the server's `DATABASE_URL` at the new database and redeploy. The
   deploy runs any migrations newer than the backup.
5. Change `BACKUP_DATABASE_URL` to the new database.

Data written after the backup is lost: up to 24 hours (ADR-053's target).
Files are not on the host, so they are untouched; a file uploaded after the
backup was taken has no row in the restored database and is purged in time
as never attached.

### The files are gone

The `waf-files` bucket deleted or emptied (ADR-059). The copies in
`waf-backups/files/` are at most a day old.

1. Create a new bucket as ADR-059 describes, or empty the old one, and a new
   read-and-write token for it.
2. Copy the files back: read with the backup's read-only key, write with the
   new token.

   ```bash
   AWS_ACCESS_KEY_ID=<backup read key id> AWS_SECRET_ACCESS_KEY=<its secret> \
     aws --endpoint-url "<endpoint>" s3 sync s3://waf-backups/files/ /tmp/files
   AWS_ACCESS_KEY_ID=<new files key id> AWS_SECRET_ACCESS_KEY=<its secret> \
     aws --endpoint-url "<endpoint>" s3 sync /tmp/files s3://<new bucket>/
   ```

3. Check that the new bucket holds every file the database knows of, with
   the new token and no prefix:

   ```bash
   BACKUP_BUCKET=<new bucket> BACKUP_FILES_PREFIX= BACKUP_S3_REGION=auto \
     BACKUP_S3_ENDPOINT="<endpoint>" BACKUP_S3_ACCESS_KEY_ID=<new files key id> \
     BACKUP_S3_SECRET_ACCESS_KEY=<its secret> \
     scripts/check-files-backup.sh "<production database URL>"
   ```

4. Put the new bucket and token in the server's `FILES_*` settings and
   redeploy.

Files uploaded since the last nightly copy are lost: up to 24 hours, as for
the database.

### A bad deploy or a bad delete

The host's point-in-time recovery to the minute before, which needs a paid
plan (ADR-053, phase 2). Without it, this is "the host is gone" with the last
nightly backup.

### One organization's mistake

Never restore the whole database: that erases every other organization's
work since the backup.

1. Restore into a **scratch** database (section 3).
2. Find the organization's id there, and copy back only the rows it needs,
   table by table, with `organization_id` in every `where`.
3. Write down what was copied and why: the audit log does not see it.

## 5. Moving to another host or bucket

- **Database host:** a restore (section 4, "the host is gone") is the move.
  Rehearse it in the drill first.
- **Bucket or region:** a new bucket set up as in section 1, new secrets, and
  the next night's backup goes there. The old bucket's backups expire on
  their own, or are copied across if a contract requires it.

## 6. If a secret leaks

- **Database URL or password:** change the password at the host, then update
  `BACKUP_DATABASE_URL` and the server's `DATABASE_URL`.
- **Private key:** in this order, so a key that works is never lost
  before its successor is proved:
  1. Make a new key pair (section 1), its copies saved, and write its
     public key in "The key in use".
  2. Set `BACKUP_AGE_RECIPIENT` to the new public key, and take a backup
     by hand (section 2).
  3. Restore that backup on a Mac with the new file (section 3).
  4. Only then set `BACKUP_AGE_IDENTITY` from the new file, and run the
     drill by hand.
  5. Keep the old key's file until every backup made with it has
     expired: GitHub's secret cannot be read back, so a file is the only
     copy that can open them.
- **Bucket login:** delete the access key at the provider and make another.
- **A files token:** roll it in R2 → Manage API tokens, then update where it
  lives: the server's `FILES_S3_*` for `waf-files-app`, GitHub's
  `BACKUP_FILES_S3_*` for `waf-files-backup-read`.

## 7. Reading the bucket's rules

What keeps a backup, and for how long, is two lists of rules at the
provider: the lifecycle rules, which delete, and the lock rules, which
refuse a delete. No script reads them (ADR-053's amendment for #869), so
they are read by command, by hand:

- after any change to the bucket, or to who can administer its account;
- before and after a move to another database, host or bucket (section 5);
- when the account changes hands;
- with the monthly check (MC-1305).

From the home folder, never while a timed step runs on the same Mac.
Wrangler is pinned, at a version at least 7 days old on the day it was
pinned, as the repository's packages are:

```bash
cd ~ && npx wrangler@4.170.0 login
npx wrangler@4.170.0 r2 bucket lock list waf-backups
npx wrangler@4.170.0 r2 bucket lifecycle list waf-backups
```

The baseline, as read on 9 December 2026. Every rule is enabled:

| Kind      | Name                   | Prefix                | What it does          |
|-----------|------------------------|-----------------------|-----------------------|
| Lifecycle | Delete daily backups   | `production/daily/`   | Expire after 31 days  |
| Lifecycle | Delete monthly backups | `production/monthly/` | Expire after 366 days |
| Lifecycle | Delete monthly files   | `files/`              | Expire after 31 days  |
| Lock      | Keep backups 30 days   | `production/`         | Kept 30 days          |
| Lock      | Keep files 30 days     | `files/`              | Kept 30 days          |
| Lock      | monthly-365-days       | `production/monthly/` | Kept 365 days         |

Where several lock rules cover an object, the longest applies, and a lock
wins over a lifecycle rule. A rule that is missing, disabled or shorter
than its line here is a finding: put it back (section 1), then find out
who changed it and why. Whoever administers the account can remove a lock
rule, from the dashboard, Wrangler or the API, so the account keeps
two-step sign-in and one named owner.

### Trying the lock

After a lock rule changes, with a canary, never a real backup:

```bash
cd ~ && echo canary > /tmp/canary.txt
npx wrangler@4.170.0 r2 object put waf-backups/production/daily/canary/by-hand-<date>.txt --file /tmp/canary.txt --remote
npx wrangler@4.170.0 r2 object delete waf-backups/production/daily/canary/by-hand-<date>.txt --remote
npx wrangler@4.170.0 r2 object get waf-backups/production/daily/canary/by-hand-<date>.txt --file /tmp/canary-back.txt --remote && cat /tmp/canary-back.txt
```

The lock held if the last line prints `canary`. Wrangler's own message
proves nothing: on 9 December 2026 it printed "Delete complete." and the
object was still there a minute later. The S3 API is the one documented to
refuse, with 409 `ObjectLockedByBucketPolicy`. The canary goes by the
daily lifecycle rule, 31 days on.

## 8. When an alarm comes

| Alarm                      | It means                                                                                                                              | Then                                                             |
|----------------------------|---------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------|
| The Backup run is red      | The dump, its encryption or its upload failed, and nothing was kept that night; a certificate that cannot be checked ends here (#742) | Read the failed step, then a backup by hand (section 2)          |
| The freshness check is red | The newest backup is over 26 hours old                                                                                                | A backup by hand, then why the scheduled one did not come (#723) |
| The outside monitor emails | A day passed with no backup calling it: the backups fail, or GitHub has paused the scheduled workflows after 60 quiet days            | Actions: enable the workflows again, then a backup by hand       |
| The Restore drill is red   | The newest backup did not restore, or a file has no copy                                                                              | Section 3 by hand, to see which                                  |

Each alarm reaches one person: GitHub's email goes to whoever last changed
the workflow file, the outside monitor's (healthchecks.io) to its own
account's address. Both are
named again when the repository or the accounts change hands.

[#869]: https://github.com/Zhenzhong-Zhou/web-app-foundation/issues/869
