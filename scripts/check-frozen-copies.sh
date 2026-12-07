#!/usr/bin/env bash
# The Parties and Invoicing screens and the sales-invoicing sample are frozen here: they live in their own repositories (eolent-parties-react, eolent-invoicing-react),
# and the copies in this repository only wait to be deleted. A change to them would be lost, so this check refuses it.
#
# Allowed under the frozen paths: CHANGELOG.md files, and in package.json files only lines that set a version (the lockstep release, dependency updates).
# A pull request that must change a frozen file anyway (a kernel change that breaks the copy's build) carries the label `frozen-copy-change`; the workflow then skips this check.
#
# Usage: scripts/check-frozen-copies.sh <base commit> <head commit>
#        scripts/check-frozen-copies.sh --self-test
set -euo pipefail

frozen=(packages/parties/ packages/invoicing/ apps/erp-sample/)

# A changed line of a package.json that only sets a version: "version": "...", or a dependency "name": "<range or workspace:*>".
version_line='^[+-][[:space:]]*"(version|@?[a-z0-9._/-]+)":[[:space:]]*"(workspace:[^"]*|[~^<>=]*[0-9][^"]*)",?[[:space:]]*$'

check() {
  local base=$1 head=$2 refused=()
  while IFS= read -r file; do
    local is_frozen=0
    for prefix in "${frozen[@]}"; do
      [[ "$file" == "$prefix"* ]] && is_frozen=1
    done
    [[ $is_frozen == 1 ]] || continue
    [[ "$(basename "$file")" == "CHANGELOG.md" ]] && continue
    if [[ "$(basename "$file")" == "package.json" ]]; then
      local other
      other=$(git diff --unified=0 "$base" "$head" -- "$file" | grep -E '^[+-]' | grep -vE '^(\+\+\+|---) ' | grep -vE "$version_line" || true)
      [[ -z "$other" ]] && continue
    fi
    refused+=("$file")
  done < <(git diff --no-renames --name-only "$base" "$head")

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
    printf '{\n  "name": "@eolent/parties",\n  "version": "0.2.0-alpha.5",\n  "main": "./src/index.ts",\n  "dependencies": {\n    "@eolent/core": "workspace:*",\n    "react": "^19.0.0"\n  }\n}\n' > packages/parties/package.json
    echo "# Changelog" > packages/parties/CHANGELOG.md
    echo "export {};" > packages/parties/src/index.ts
    echo "export {};" > packages/core/index.ts
    git add -A && git commit -q -m base
    base=$(git rev-parse HEAD)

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
    sed -i.bak 's#./src/index.ts#./src/main.ts#' packages/parties/package.json && rm packages/parties/package.json.bak && git commit -qam entry
    expect 1 "another package.json change is refused"
    echo "export const y = 2;" > packages/parties/src/index.ts && git commit -qam feature
    expect 1 "a source change is refused"
    git mv packages/parties/src/index.ts packages/core/moved.ts && git commit -qm move
    expect 1 "a move out of a frozen path is refused"
    git rm -q packages/parties/src/index.ts && git commit -qm delete
    expect 1 "a deletion of a frozen file is refused"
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
