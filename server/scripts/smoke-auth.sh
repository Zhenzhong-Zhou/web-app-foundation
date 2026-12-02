#!/usr/bin/env bash
# Smoke test against a *running dev server*. Hits the development database and
# leaves rows behind — not a substitute for the e2e suite.
set -euo pipefail

BASE="${BASE:-http://localhost:3000/v1}"

# Localhost only, because "leaves rows behind" is not a local-only property:
# pointed at a deployment this filled production with fourteen "Smoke Co"
# organizations and their users before anyone looked.
case "$BASE" in
  http://localhost:*|http://127.0.0.1:*) ;;
  *)
    echo "  smoke-auth registers real accounts and is localhost-only." >&2
    echo "  Set SMOKE_ALLOW_REMOTE=1 to override." >&2
    [ "${SMOKE_ALLOW_REMOTE:-}" = "1" ] || exit 1
    ;;
esac

# One jar per identity the script needs to be. Sharing a single jar lets a
# failed-login flood or a cleared cookie leak into a later check and make it
# pass or fail for the wrong reason.
JAR="$(mktemp)"        # the authenticated session under test
NAKED="$(mktemp)"      # never authenticated
FLOODJAR="$(mktemp)"   # rate-limit attempts only
PROBE="$(mktemp)"      # the throwaway registration that tests the limit
BODY="$(mktemp)"
HEADERS="$(mktemp)"
trap 'rm -f "$JAR" "$NAKED" "$FLOODJAR" "$PROBE" "$BODY" "$HEADERS"' EXIT

EMAIL="smoke-$(date +%s)@example.com"
# A new one each run, 30 characters: a dev server asks the leak lookup
# (ADR-096), and a random password is on neither its list nor the obvious
# one, so the run never depends on what the service holds. od reads its
# 12 bytes and stops, so no pipe is cut under pipefail.
PASSWORD="smoke-$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')"

# Body arrives on stdin, so no JSON is ever escaped inside a shell string.
post() { # post <path> [jar]   < body
  local jar="${2:-$JAR}"
  curl -sS --max-time 30 -o "$BODY" -w '%{http_code}' -X POST "$BASE$1" \
    -b "$jar" -c "$jar" \
    -H 'Content-Type: application/json' \
    -H 'X-Requested-With: XMLHttpRequest' \
    --data-binary @-
}

post_empty() { # post_empty <path> [jar]
  local jar="${2:-$JAR}"
  curl -sS --max-time 30 -o "$BODY" -w '%{http_code}' -X POST "$BASE$1" \
    -b "$jar" -c "$jar" -H 'X-Requested-With: XMLHttpRequest'
}

get() { # get <path> [jar]
  local jar="${2:-$JAR}"
  curl -sS --max-time 30 -o "$BODY" -w '%{http_code}' "$BASE$1" -b "$jar" -c "$jar"
}

check() { # check <expected> <actual> <label>
  if [ "$1" = "$2" ]; then
    printf '  ok    %-32s %s\n' "$3" "$2"
  else
    printf '  FAIL  %-32s expected %s, got %s\n' "$3" "$1" "$2"
    cat "$BODY"; echo; exit 1
  fi
}

registration() {
  printf '{"email":"%s","password":"%s","name":"Smoke","organizationName":"Smoke Co"}' \
    "$1" "$PASSWORD"
}

credentials() {
  printf '{"email":"%s","password":"%s"}' "$1" "$2"
}

# Follows BASE rather than assuming localhost. 60s because a free instance
# spins down after fifteen minutes and takes about a minute to wake.
if ! curl -sS -o /dev/null --max-time 60 "${BASE%/v1}/health"; then
  echo "  server not reachable at $BASE" >&2
  exit 1
fi

# Register is capped at 5/minute per IP and this script uses two of those per
# run, so back-to-back runs exhaust it. Fail with an explanation rather than a
# 429 that reads like a broken endpoint.
if [ "$(registration "probe-$(date +%s)@example.com" | post /auth/register "$PROBE")" = 429 ]; then
  echo "  register is rate limited — wait a minute and re-run" >&2
  exit 1
fi

echo "using $EMAIL"

check 201 "$(registration "$EMAIL" | post /auth/register)" "register"

check 400 "$(printf '{"token":"%s"}' "$(head -c 43 /dev/zero | tr '\0' 'a')" \
  | post /auth/verify-email)" "verify-email, unknown token"

# Identical status either way. The second is the check that matters: an
# endpoint answering differently for an unknown address is the enumeration
# oracle login carefully is not.
check 202 "$(printf '{"email":"%s"}' "$EMAIL" | post /auth/forgot-password "$NAKED")" "forgot password"
check 202 "$(printf '{"email":"nobody-%s@example.com"}' "$(date +%s)" \
  | post /auth/forgot-password "$NAKED")" "forgot password, unknown address"

# The only request here that proves TenantDb resolved its context from the
# session middleware. If that chain breaks, this is where it shows — as a 500,
# not a 401.
check 200 "$(get /users)" "list members"

check 200 "$(get /auth/me)" "me"
check 200 "$(get /audit)" "audit log"
check 409 "$(registration "$EMAIL" | post /auth/register)" "register again"
check 200 "$(credentials "$EMAIL" "$PASSWORD" | post /auth/login)" "login"
check 200 "$(credentials "$(echo "$EMAIL" | tr '[:lower:]' '[:upper:]')" "$PASSWORD" | post /auth/login)" "login, mixed case"
check 401 "$(credentials "$EMAIL" "wrong" | post /auth/login "$NAKED")" "login, wrong password"

check 400 "$(printf '{"email":"%s","password":"%s","extra":1}' "$EMAIL" "$PASSWORD" \
  | post /auth/login "$NAKED")" "login, unknown field"

# Must be indistinguishable. Printed rather than asserted: the error body
# carries a request id that differs per call.
credentials "$EMAIL" "wrong" | post /auth/login "$NAKED" >/dev/null
WRONG="$(cat "$BODY")"
credentials "nobody-$(date +%s)@example.com" "wrong" | post /auth/login "$NAKED" >/dev/null
MISSING="$(cat "$BODY")"
printf '\n  wrong password : %s\n  unknown email  : %s\n\n' "$WRONG" "$MISSING"

# Its own email bucket and its own jar, so the block cannot strand the account
# used above or leak cookie state into the logout checks.
FLOOD="flood-$(date +%s)@example.com"
for _ in $(seq 1 10); do
  credentials "$FLOOD" "wrong" | post /auth/login "$FLOODJAR" >/dev/null
done
check 429 "$(credentials "$FLOOD" "wrong" | post /auth/login "$FLOODJAR")" "rate limit"

# The first check that a protected route actually rejects — everything above
# this point is @Public().
check 401 "$(post_empty /auth/logout "$NAKED")" "logout, no cookie"

check 200 "$(credentials "$EMAIL" "$PASSWORD" | post /auth/login)" "login before logout"
check 204 "$(post_empty /auth/logout)" "logout"

# Passes whether curl dropped the cleared cookie or kept a dead value: both end
# in 401, because the row is gone either way.
check 401 "$(post_empty /auth/logout)" "logout, cookie already revoked"

# The clearing cookie must mirror the one that was set. A mismatched Path
# writes a *second* cookie instead of removing the first, and the original
# stays in the browser.
#
# Its own account: $EMAIL has been through five logins by now and the limit is
# ten per fifteen minutes on email + IP.
FLAGS_EMAIL="flags-$(date +%s)@example.com"
check 201 "$(registration "$FLAGS_EMAIL" | post /auth/register)" "register for flags check"
check 200 "$(credentials "$FLAGS_EMAIL" "$PASSWORD" | post /auth/login)" "login for flags check"

curl -sS -o /dev/null -D "$HEADERS" -X POST "$BASE/auth/logout" \
  -b "$JAR" -c "$JAR" -H 'X-Requested-With: XMLHttpRequest'

CLEARED="$(grep -i '^set-cookie:' "$HEADERS" || true)"

if printf '%s' "$CLEARED" | grep -qi 'path=/' &&
   printf '%s' "$CLEARED" | grep -qi 'samesite=lax'; then
  printf '  ok    %-32s Path=/ SameSite=Lax\n' "logout cookie flags"
else
  printf '  FAIL  %-32s %s\n' "logout cookie flags" "${CLEARED:-<no set-cookie>}"
  exit 1
fi

# A POST without the header is what a cross-site form looks like. Needs a live
# session, or SessionGuard rejects it as 401 before CsrfGuard ever runs.
check 200 "$(credentials "$FLAGS_EMAIL" "$PASSWORD" | post /auth/login)" "login for csrf check"
check 403 "$(curl -sS -o "$BODY" -w '%{http_code}' -X POST "$BASE/auth/logout" \
  -b "$JAR" -c "$JAR")" "logout, no csrf header"

echo "  done"