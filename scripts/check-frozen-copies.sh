#!/usr/bin/env bash
# The Parties and Invoicing screens and the sales-invoicing sample are frozen here: they live in their own repositories (eolent-parties-react, eolent-invoicing-react),
# and the copies in this repository only wait to be deleted. A change to them would be lost, so this check refuses it.
#
# Allowed under the frozen paths: CHANGELOG.md files, and a package.json whose only differences are its "version" and the version ranges of dependencies it already has
# (the lockstep release, dependency updates). Any other difference in a package.json is refused, compared as JSON, not as lines.
# A pull request that must change a frozen file anyway (a kernel change that breaks the copy's build) carries the label `frozen-copy-change`; the workflow then skips this check.
#
# Usage: scripts/check-frozen-copies.sh <base commit> <head commit>
#        scripts/check-frozen-copies.sh --self-test
set -euo pipefail

frozen=(packages/parties/ packages/invoicing/ apps/erp-sample/)

# Whether a package.json changed only in its version and in the ranges of existing dependencies. A range is a semver range or a workspace: specifier.
versions_only() { # <base> <head> <file>
  python3 -c '
import json, re, sys
before, after = (json.loads(t) if t.strip() else None for t in (sys.argv[1], sys.argv[2]))
if before is None or after is None:
    sys.exit(1)
version = re.compile(r"^(workspace:.*|[~^<>= ]*\d[0-9A-Za-z.+-]*( *(\|\||[<>=]+) *[~^]?\d[0-9A-Za-z.+-]*)*)$")
sections = ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies")
def strip(doc):
    doc = dict(doc)
    doc.pop("version", None)
    for name in sections:
        if name in doc:
            doc[name] = sorted(doc[name])
    return doc
if strip(before) != strip(after):
    sys.exit(1)
for name in sections:
    for dep, value in after.get(name, {}).items():
        if value != before[name][dep] and not (version.match(value) and version.match(before[name][dep])):
            sys.exit(1)
' "$(git show "$1:$3" 2>/dev/null || true)" "$(git show "$2:$3" 2>/dev/null || true)"
}

check() {
  local base=$1 head=$2 refused=() files
  # Both commits must exist: an empty or unknown one (a failed merge-base, a shallow checkout) stops the check instead of passing it. The list is a plain
  # assignment, not a process substitution, so that a failing git diff stops the script too (set -e).
  git rev-parse --quiet --verify "${base:-missing}^{commit}" > /dev/null || { echo "Unknown base commit: '$base'"; return 2; }
  git rev-parse --quiet --verify "${head:-missing}^{commit}" > /dev/null || { echo "Unknown head commit: '$head'"; return 2; }
  # NUL-separated and unquoted (-z), so a name with any character is compared as it is; into a file, so that a failing git diff stops the script (set -e).
  files=$(mktemp)
  git diff -z --no-renames --name-only "$base" "$head" > "$files" || { rm -f "$files"; return 2; }
  while IFS= read -r -d '' file; do
    local is_frozen=0
    for prefix in "${frozen[@]}"; do
      [[ "$file" == "$prefix"* ]] && is_frozen=1
    done
    [[ $is_frozen == 1 ]] || continue
    [[ "$(basename "$file")" == "CHANGELOG.md" ]] && continue
    if [[ "$(basename "$file")" == "package.json" ]]; then
      versions_only "$base" "$head" "$file" && continue
    fi
    refused+=("$file")
  done < "$files"
  rm -f "$files"

  if ((${#refused[@]} > 0)); then
    echo "These files are frozen copies of add-on modules that live in their own repositories (eolent-parties-react, eolent-invoicing-react):"
    printf '  %s\n' "${refused[@]}"
    echo "Make the change there. If this pull request must change them anyway (the kernel broke their build), add the label frozen-copy-change."
    return 1
  fi
  echo "No change to the frozen add-on copies."
}

self_test() {
  local dir
  dir=$(mktemp -d)
  trap 'rm -rf "$dir"' RETURN
  (
    cd "$dir"
    git init -q
    git config user.email test@example.com
    git config user.name test
    mkdir -p packages/parties/src packages/core
    printf '{\n  "name": "@eolent/parties",\n  "version": "0.2.0-alpha.5",\n  "description": "1 module",\n  "main": "./src/index.ts",\n  "dependencies": {\n    "@eolent/core": "workspace:*",\n    "react": "^19.0.0"\n  }\n}\n' > packages/parties/package.json
    echo "# Changelog" > packages/parties/CHANGELOG.md
    echo "export {};" > packages/parties/src/index.ts
    echo "export {};" > packages/core/index.ts
    git add -A && git commit -q -m base
    base=$(git rev-parse HEAD)

    for bad in "" 0000000000000000000000000000000000000000; do
      if "$script" "$bad" HEAD > /dev/null; then echo "self-test failed: an unknown base ('$bad') passed"; exit 1; fi
    done

    expect() { # <0 pass | 1 refuse> <description>
      local got=0
      "$script" "$base" HEAD > /dev/null || got=1
      [[ $got == "$1" ]] || { echo "self-test failed: $2"; exit 1; }
      git reset -q --hard "$base"
    }

    echo "export const x = 1;" > packages/core/index.ts && git commit -qam kernel
    expect 0 "a kernel change passes"
    sed -i.bak 's/0.2.0-alpha.5/0.2.0-alpha.6/; s/\^19.0.0/^19.1.0/' packages/parties/package.json && rm packages/parties/package.json.bak
    echo "## 0.2.0-alpha.6" >> packages/parties/CHANGELOG.md && git commit -qam release
    expect 0 "a release and a dependency update pass"
    echo "## 0.2.0-alpha.6" >> packages/parties/CHANGELOG.md && git commit -qam changelog
    expect 0 "a CHANGELOG.md change alone passes"
    sed -i.bak 's/"1 module"/"2 modules"/' packages/parties/package.json && rm packages/parties/package.json.bak && git commit -qam description
    expect 1 "a description that starts with a digit is refused"
    printf '{\n  "name": "@eolent/parties",\n  "version": "0.2.0-alpha.5",\n  "description": "1 module",\n  "main": "./src/index.ts",\n  "dependencies": {\n    "@eolent/core": "workspace:*",\n    "left-pad": "1.3.0",\n    "react": "^19.0.0"\n  }\n}\n' > packages/parties/package.json && git commit -qam newdep
    expect 1 "a new dependency is refused"
    sed -i.bak 's#./src/index.ts#./src/main.ts#' packages/parties/package.json && rm packages/parties/package.json.bak && git commit -qam entry
    expect 1 "another package.json change is refused"
    echo "export const y = 2;" > packages/parties/src/index.ts && git commit -qam feature
    expect 1 "a source change is refused"
    git mv packages/parties/src/index.ts packages/core/moved.ts && git commit -qm move
    expect 1 "a move out of a frozen path is refused"
    git rm -q packages/parties/src/index.ts && git commit -qm delete
    expect 1 "a deletion of a frozen file is refused"
    printf 'x' > "packages/parties/src/přehled.ts" && git add -A && git commit -qm unicode
    expect 1 "a frozen file with a non-ASCII name is refused"
    mkdir -p apps/erp-sample && echo x > apps/erp-sample/a.ts && git add -A && git commit -qm sample
    expect 1 "a new file in the sample is refused"
  ) || return 1
  echo "The frozen-copies check refuses what it should."
}

script=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
if [[ "${1:-}" == "--self-test" ]]; then
  self_test
else
  [[ $# == 2 ]] || { echo "usage: $0 <base> <head> | --self-test"; exit 2; }
  check "$1" "$2"
fi
