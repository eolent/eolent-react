#!/usr/bin/env bash
# Warns when a pull request pins a sibling repository at a commit that is not on the sibling's default branch.
#
#   scripts/check-pin-on-main.sh <base-commit> <head-commit> <ref-file> <sibling-url>
#   scripts/check-pin-on-main.sh --self-test
#
# Example: scripts/check-pin-on-main.sh "$BASE_SHA" "$HEAD_SHA" dotnet-ref.txt https://github.com/eolent/eolent-dotnet.git
#
# If the ref file is unchanged between the two commits, nothing is checked. Otherwise the commit it names at <head-commit>
# must be an ancestor of the sibling's default branch (the sibling is fetched without a depth limit). If it is not, or
# the check cannot be made, the script prints a warning annotation (::warning::) and still exits 0: the warning means
# "the pinned sibling pull request is not merged yet", or "was squashed away", and a person decides. It never fails the
# run because of what it found (docs/plans/coupled-pr-ci.md in eolent/eolent, sections 4.1 and 6). Only a wrong call
# (the usage message) exits 2.
set -uo pipefail

check() {
  local base=$1 head=$2 ref_file=$3 url=$4 pinned work

  if git diff --quiet "$base" "$head" -- "$ref_file" 2>/dev/null; then
    echo "$ref_file is not changed by this pull request: nothing to check."
    return 0
  fi

  pinned=$(git show "$head:$ref_file" 2>/dev/null | tr -d '[:space:]')
  if [[ ! "$pinned" =~ ^[0-9a-f]{40}$ ]]; then
    echo "::warning file=$ref_file::$ref_file does not hold a 40 character commit, so it cannot be checked against the default branch of $url."
    return 0
  fi

  work=$(mktemp -d)
  if ! git init -q "$work" || ! git -C "$work" fetch -q --no-tags "$url" HEAD; then
    echo "::warning file=$ref_file::Could not fetch the default branch of $url, so the pin $pinned was not checked against it."
    rm -rf "$work"
    return 0
  fi

  if git -C "$work" merge-base --is-ancestor "$pinned" FETCH_HEAD 2>/dev/null; then
    echo "$ref_file pins $pinned, which is on the default branch of $url."
  else
    echo "::warning file=$ref_file::$ref_file pins $pinned, which is not on the default branch of $url. If it is the head of a sibling pull request, merge that pull request first (with a merge commit); if it was squashed or rebased away, move the pin to the merged commit before merging this one."
  fi
  rm -rf "$work"
  return 0
}

self_test() {
  local tmp sibling repo c1 c2 side out failed=0
  tmp=$(mktemp -d)
  export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.invalid GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.invalid
  sibling=$tmp/sibling
  repo=$tmp/repo

  git init -q -b main "$sibling"
  git -C "$sibling" commit -q --allow-empty -m one
  c1=$(git -C "$sibling" rev-parse HEAD)
  git -C "$sibling" commit -q --allow-empty -m two
  c2=$(git -C "$sibling" rev-parse HEAD)
  git -C "$sibling" checkout -q -b side "$c1"
  git -C "$sibling" commit -q --allow-empty -m side
  side=$(git -C "$sibling" rev-parse HEAD)
  git -C "$sibling" checkout -q main

  git init -q -b main "$repo"
  echo "$c1" > "$repo/ref.txt"
  git -C "$repo" add ref.txt
  git -C "$repo" commit -q -m base
  local base
  base=$(git -C "$repo" rev-parse HEAD)

  expect() { # <name> <want: warn|ok> <head> <url>
    out=$(cd "$repo" && check "$base" "$3" ref.txt "$4" 2>&1)
    local rc=$?
    local got=ok
    grep -q '^::warning' <<< "$out" && got=warn
    if [[ $rc -ne 0 || "$got" != "$2" ]]; then
      echo "FAIL $1: exit $rc, wanted $2, got $got"; echo "$out"; failed=1
    else
      echo "ok   $1"
    fi
  }
  pin() { echo "$1" > "$repo/ref.txt"; git -C "$repo" commit -q -am "pin $1"; git -C "$repo" rev-parse HEAD; }

  expect "ref file unchanged" ok "$base" "$sibling"
  expect "pin on the default branch (older commit)" ok "$(pin "$c2")" "$sibling"
  expect "pin on the default branch (head)" ok "$(pin "$c1")" "$sibling"
  expect "pin on a side branch only" warn "$(pin "$side")" "$sibling"
  expect "pin that does not exist" warn "$(pin 0000000000000000000000000000000000000000)" "$sibling"
  expect "ref file that is not a commit" warn "$(pin not-a-commit)" "$sibling"
  expect "sibling that cannot be fetched" warn "$(pin "$c2")" "$tmp/missing"

  rm -rf "$tmp"
  if [[ $failed -ne 0 ]]; then echo "check-pin-on-main.sh self-test failed"; return 1; fi
  echo "check-pin-on-main.sh self-test passed"
}

if [[ ${1:-} == --self-test ]]; then
  self_test
  exit $?
fi
if [[ $# -ne 4 ]]; then
  echo "usage: $0 <base-commit> <head-commit> <ref-file> <sibling-url> | --self-test" >&2
  exit 2
fi
check "$@"
exit 0
