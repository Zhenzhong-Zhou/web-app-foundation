#!/usr/bin/env bash
#
# Runs a command that asks npm's registry something, and tries it again
# when it fails on a passing error, one that clears by itself (#866):
#
#     scripts/registry-retry.sh npm audit signatures
#
# CI's blocking registry steps run through it. npm retries a request that
# fails on the network or comes back 408, 420, 429 or 5xx, but not one that
# comes back a success whose body is not the JSON it wanted, as the
# registry's plain "OK" on 8 December 2026 was.
#
# Up to three tries, waiting 20 seconds and then 60. A try is made again
# only when its output names FETCH_ERROR, ECONNRESET, ETIMEDOUT, EAI_AGAIN,
# E429 or an E5 code (500 to 599); any other failure, a signature found
# wrong or an audit finding, ends the run on the first try, with its own
# output and status. A try that passes after a passing error leaves a
# GitHub warning naming the command and the error; three passing errors
# leave an error line saying no package was found wrong.
#
# REGISTRY_RETRY_WAITS replaces the two waits, in seconds ("0 0" in the
# tests). Written for the bash that ships with macOS (3.2).

set -uo pipefail

if [[ $# -eq 0 ]]; then
  echo 'registry-retry.sh: give it the command to run.' >&2
  exit 2
fi

read -r -a waits <<<"${REGISTRY_RETRY_WAITS:-20 60}"
tries=$((${#waits[@]} + 1))
passing='(^|[^A-Za-z0-9_])(FETCH_ERROR|ECONNRESET|ETIMEDOUT|EAI_AGAIN|E429|E5[0-9][0-9])([^A-Za-z0-9_]|$)'

log=$(mktemp "${TMPDIR:-/tmp}/registry-retry.XXXXXX")
trap 'rm -f "$log"' EXIT

seen=''
try=1
while :; do
  # The output shown as it comes, and kept to be read for a passing error.
  "$@" 2>&1 | tee "$log"
  status=${PIPESTATUS[0]}

  if [[ $status -eq 0 ]]; then
    if [[ -n $seen ]]; then
      echo "::warning::'$*' passed on try $try of $tries, after the registry's passing error $seen."
    fi
    exit 0
  fi

  error=$(grep -oE "$passing" "$log" | head -n 1 | tr -cd 'A-Z0-9_')
  if [[ -z $error ]]; then
    exit "$status"
  fi
  seen=$error

  if [[ $try -ge $tries ]]; then
    echo "::error::'$*' failed $tries times on the registry's passing error $error: the registry did not answer, no package was found wrong, and the job can be re-run."
    exit "$status"
  fi

  wait=${waits[$((try - 1))]}
  echo "registry-retry.sh: try $try of $tries failed on the registry's passing error $error; trying again in ${wait}s." >&2
  sleep "$wait"
  try=$((try + 1))
done
