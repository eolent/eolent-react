#!/usr/bin/env bash
# Checks out a sibling repository of the eolent organisation at the commit named in a ref file of this repository.
#
#   scripts/checkout-sibling.sh <sibling> <ref-file> <target-path>
#
# Example: scripts/checkout-sibling.sh eolent-dotnet dotnet-ref.txt eolent-dotnet
#
# The ref file holds one 40-character commit (whitespace around it is ignored). The sibling is public, so the fetch is
# by commit over https with no credentials and works the same for fork pull requests. Nothing is read from a branch.
set -euo pipefail

if [[ $# -ne 3 ]]; then
  echo "usage: $0 <sibling> <ref-file> <target-path>" >&2
  exit 2
fi
sibling=$1
ref_file=$2
target=$3

[[ "$sibling" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "The sibling name '$sibling' is not a repository name." >&2; exit 2; }
[[ -f "$ref_file" ]] || { echo "$ref_file does not exist." >&2; exit 1; }

ref=$(tr -d '[:space:]' < "$ref_file")
[[ "$ref" =~ ^[0-9a-f]{40}$ ]] || { echo "$ref_file must hold the 40 character commit of eolent/$sibling." >&2; exit 1; }

git init -q "$target"
git -C "$target" fetch -q --depth 1 "https://github.com/eolent/$sibling.git" "$ref"
git -C "$target" checkout -q FETCH_HEAD
echo "$sibling at $ref in $target"
