# shellcheck shell=bash
# Shared by backup.sh, restore.sh and backup-latest.sh (ADR-053). Sourced,
# never run: it only defines functions.

die() {
  echo "error: $*" >&2
  exit 1
}

note() {
  echo "==> $*" >&2
}

require_env() {
  local name
  for name in "$@"; do
    [[ -n "${!name:-}" ]] || die "$name is not set (see docs/runbooks/restore.md)"
  done
}

require_tool() {
  command -v "$1" >/dev/null 2>&1 || die "$1 is not installed. $2"
}

# pg_dump and pg_restore must be the server's major version or newer: an
# older client refuses a newer server. Production runs Postgres 18.
require_pg_client() {
  local tool=$1 major
  require_tool "$tool" "macOS: brew install libpq && brew link --force libpq. Ubuntu: install postgresql-client-18 from apt.postgresql.org."
  major=$("$tool" --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')
  ((major >= 18)) || die "$tool is version $major; Postgres 18 needs 18 or newer"
}

# Runs a Postgres client with the backup's TLS settings (#742): unset,
# BACKUP_PGSSLMODE leaves the server's certificate and name checked against
# the system's own authorities, so no other server is given the password or
# sends the dump. A PGSSLROOTCERT already set is kept, for a server a public
# authority did not sign. Set, BACKUP_PGSSLMODE is used as it is, with no
# root certificate from here: libpq refuses sslrootcert=system beside a mode
# weaker than verify-full. A certificate that cannot be checked fails the
# client, which says why; nothing tries again without the check.
with_backup_tls() {
  with_tls "${BACKUP_PGSSLMODE:-}" "$@"
}

# with_tls <mode> <command...>: the rule above, the mode given instead of
# BACKUP_PGSSLMODE's.
with_tls() {
  local mode=$1
  shift
  if [[ -n $mode ]]; then
    PGSSLMODE=$mode "$@"
  else
    PGSSLMODE=verify-full PGSSLROOTCERT=${PGSSLROOTCERT:-system} "$@"
  fi
}

# The host in a postgresql:// URL.
host_of() {
  sed -E 's|^[a-z]+://([^@/]*@)?([^:/?]+).*|\2|' <<<"$1"
}

is_this_machine() {
  case $1 in
    localhost | 127.0.0.1 | ::1) return 0 ;;
    *) return 1 ;;
  esac
}

# The restore and the files check run a client against <url> with the same
# rule (#744), RESTORE_PGSSLMODE in BACKUP_PGSSLMODE's place, but for a
# database on this machine, which keeps prefer unless that is set.
with_restore_tls() {
  local url=$1 mode=${RESTORE_PGSSLMODE:-}
  shift
  if [[ -z $mode ]] && is_this_machine "$(host_of "$url")"; then
    mode=prefer
  fi
  with_tls "$mode" "$@"
}

# sha256sum on Linux, shasum on macOS: the same digest, two names.
sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

# Bytes, the same on Linux (GNU stat) and macOS (BSD stat).
size_of() {
  wc -c <"$1" | tr -d ' '
}

# aws with the endpoint added when one is set: AWS itself needs none, and
# Backblaze, R2 and MinIO each need theirs. Credentials come from the
# standard AWS_* variables, mapped from BACKUP_S3_* by the caller.
s3() {
  if [[ -n "${BACKUP_S3_ENDPOINT:-}" ]]; then
    aws --endpoint-url "$BACKUP_S3_ENDPOINT" s3 "$@"
  else
    aws s3 "$@"
  fi
}

use_s3_credentials() {
  require_env BACKUP_BUCKET BACKUP_S3_REGION BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY
  require_tool aws "Install the AWS CLI (it talks to any S3-compatible store)."
  export AWS_ACCESS_KEY_ID=$BACKUP_S3_ACCESS_KEY_ID
  export AWS_SECRET_ACCESS_KEY=$BACKUP_S3_SECRET_ACCESS_KEY
  export AWS_DEFAULT_REGION=$BACKUP_S3_REGION
}

# Seconds since the epoch for a backup's stamp, 20261003T100000Z, on GNU
# date (Linux) and BSD date (macOS) alike.
epoch_of_stamp() {
  local stamp=$1
  date -u -d "${stamp:0:4}-${stamp:4:2}-${stamp:6:2} ${stamp:9:2}:${stamp:11:2}:${stamp:13:2}" +%s 2>/dev/null ||
    date -u -j -f "%Y%m%dT%H%M%SZ" "$stamp" +%s
}

# The stamp inside a backup's name: production-20261003T100000Z.dump.age.
stamp_of() {
  sed -E 's/.*-([0-9]{8}T[0-9]{6}Z).*/\1/' <<<"$1"
}
