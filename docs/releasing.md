# Releasing the packages

The nine packages (`@eolent/api-client`, `core`, `ui`, `shell`, `identity`, `tenants`, `audit`, `parties` and `invoicing`) are released together with one version (ADR 0004, lockstep: the changesets configuration keeps them in one fixed group). The release workflow (`.github/workflows/release.yml`) does everything up to the publication on every version tag, and publishes only when two switches are on. The gates a release must pass are in the hub's [release checklist](https://github.com/eolent/eolent/blob/main/docs/release-checklist.md).

## What the pipeline does

| Step                            | Where                                                            | What it guarantees                                                                                                                                                                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build every package into `dist` | `pnpm build` (`scripts/build-package.ts`)                        | JavaScript with `.js` import paths, declarations with `.js` import paths, stylesheets and the licence copied in. In the repository the packages still point at `src`; the entry points into `dist` are set by `publishConfig` when a package is packed                                       |
| Pack and check                  | `pnpm check:packages`, in CI (job `packages`) and in the release | in every tarball: scope `@eolent`, not private, licence, repository, README and LICENSE, compiled files, no sources, no test files, entry points into `dist`; [publint](https://publint.dev) and [are-the-types-wrong](https://arethetypeswrong.github.io) (ESM-only profile) report nothing |
| Consumer smoke test             | `pnpm check:consumer`, in CI and in the release                  | the tarballs install into an empty project, type-check with strict settings (declaration files included) and every entry point loads in Node                                                                                                                                                 |
| Pack, SBOM, attestation         | `release.yml`, job `pack`, on a `v*` tag or a manual run         | the tag equals the version of the packages; a CycloneDX bill of materials is written; where the repository is public, GitHub attests where each tarball was built                                                                                                                            |
| Publish                         | `release.yml`, job `publish`                                     | see below                                                                                                                                                                                                                                                                                    |

## The trademark gate

While no trademark clearance is recorded, **only an alpha prerelease can be released**: `scripts/check-release-version.sh` (a step of the `pack` job, before anything is built or installed, so a tag of any other version fails there, long before the publication) accepts `X.Y.Z-alpha.N` and nothing else. Only when the maintainer has recorded the clearance (a dated line headed "Clearance" at the end of the names and trademark issue in the maintainers' planning notes) and sets the repository variable **`TRADEMARK_CLEARED`** to `true` does a beta, a release candidate or a stable version pass. The variable lives in the repository's settings, so a tag cannot change it.

**What the gate is, and is not.** The gate step and the script run from the tagged commit, so the gate is a **review control**, not a barrier against a person who may push a commit and a tag: they could remove it in the commit they tag. What stands against that is, in order: a change to `.github/workflows/` or to the script is a change that the code-owners file sends to the maintainer for review (`.github/CODEOWNERS`, once branch protection requires it, which public repositories allow); the publication still needs `PUBLISH_ENABLED` and the approval of the `release` environment by the maintainer; and a tag ruleset can limit who may push `v*` tags (to be set when the repository is made public, plan item GL3). CI checks that the workflow calls the gate before it packs and that the gate step has no `if:` and no `continue-on-error:`, so removing or disabling the gate shows as a failing check on the pull request that does it. The rule itself has a self-test that CI runs on every pull request.

## The two switches that guard publication

1. The repository variable **`PUBLISH_ENABLED`** is `true`. Alpha prereleases (`X.Y.Z-alpha.N`) may be published before the trademark clearance (decision Q2 of 2026-11-25, recorded in the hub's [release checklist](https://github.com/eolent/eolent/blob/main/docs/release-checklist.md): the registry names and organisations are reserved first, the clearance goes on in parallel), so the variable is set when steps 1 to 4 of the one-time setup below are done (the packages exist and have their trusted publishers). Every other version (beta, release candidate, stable) is stopped by the trademark gate above until `TRADEMARK_CLEARED` is set as well.
2. The **`release` environment** has a required reviewer (the maintainer). The publish job waits for their approval every time.

When both hold, the job publishes the tarballs with `npm publish --provenance` and **trusted publishing**: there is no npm token in the repository or its secrets.

## One-time setup (the maintainer, on the websites)

1. npmjs.com: the organisation `eolent` exists (it owns the scope `@eolent`).
2. A package must exist on npm before it can be given a trusted publisher. The first publication of each package is therefore done once by hand from a maintainer's machine, with two-factor authentication. This manual publish does not pass through the workflow, so the gate does not govern it: it keeps the controls of the release: the maintainer publishes only the tarballs that the release job produced for the tagged commit (downloaded from its run, never rebuilt), only an alpha, with `--tag next` and never `--tag latest` (npm itself also gives a package's first publication the tag `latest`: that side effect is accepted while no stable version exists, or removed with `npm dist-tag rm <package> latest`), the person who approves the `release` environment is the person who publishes, and the publication is recorded in the release notes (for example `npm publish --access public --tag next` of a tarball that the release job produced). Until the packages exist, do not attempt trusted publishing.
3. npmjs.com, each package, Settings, Trusted Publisher: GitHub Actions, organisation `eolent`, repository `eolent-react`, workflow `release.yml`, environment `release`.
4. GitHub, repository settings: create the environment `release` with the maintainer as required reviewer.
5. Leave `PUBLISH_ENABLED` unset until steps 1 to 4 are done (the packages exist and have their trusted publishers); then set it to `true`, so that the next alpha tag can be published by the workflow. It does not lift the trademark gate: a version that is not an alpha still stops at the first step of the `pack` job.

## To release

1. **By hand today** (see the note below): in a pull request, raise the `version` of every package in `packages/` (the private ones too) and add a section for it to its `CHANGELOG.md`; all checks green. The intended flow, once the changesets state is repaired, is a changeset for each change (`pnpm changeset`) and `pnpm version-packages` in the pull request that raises the versions and writes the changelogs. The repository is in the changesets **pre mode** (tag `alpha`, `.changeset/pre.json`): the versions are `0.1.0-alpha.N`, and the first stable release is made after `pnpm changeset pre exit`. In pre mode `changeset version` does not delete the changesets it consumes: this version of the tool moves them to `.changeset/pre/` and writes only `mode` and `tag` to `pre.json` (checked by running `pnpm changeset pre enter alpha` and `pnpm changeset version` on `main`), so a `.changeset/pre/` directory is expected and is not hand-made.
   **State of the changesets today:** `.changeset/pre.json` holds only `mode` and `tag` (no `initialVersions` or `changesets`), and `.changeset/pre/` holds the changesets that went into `0.1.0-alpha.1`, which `changeset version` reads as changesets of their own (it stops on the one that names a private package). So `pnpm version-packages` does not run here, and `0.1.0-alpha.1`, `0.1.0-alpha.2` and `0.2.0-alpha.1` were made by hand: the version of **every** package in `packages/` (the private ones too, `tests/layout.test.ts` demands one version) in its `package.json`, and a section in its `CHANGELOG.md`. Before the next release that has real changesets, repair that state (a complete `pre.json`, the consumed changesets out of the folder `changeset version` reads) in a pull request of its own.
2. Tag the merge commit `vX.Y.Z` (or `vX.Y.Z-alpha.N`) and push the tag. The tag must equal the version, or the workflow stops.
3. Read the `pack` job: the checked tarballs and the SBOM are its artifacts. To rehearse, run the workflow by hand from the Actions tab (`publish` off): the artifacts are produced and nothing is pushed.
4. With `PUBLISH_ENABLED` on, approve the `release` environment.

Only a version tag publishes: a manual run publishes only when it was started from a tag and with `publish` on, never from a branch. The publish job refuses to run unless the CI workflow has succeeded on the tagged commit. A prerelease version (`0.1.0-alpha.1`) is published under the npm dist-tag `next`, never `latest`. A package whose version is already on npm is skipped, so a run that stopped half way can be run again. The attestation runs in its own job, so the build and the tests have no permission to write attestations.

A published version cannot be changed or reused. A mistake is fixed with a new version, and the bad one is deprecated.

## Known gaps

- **While the repository is private there is no build-origin attestation** (the job is skipped, not failed). The release still has the SBOM and, on npm, the provenance statement that npm creates for a public package. Make the repository public before the first release that should carry both.
- The workflow's write-permission action (`attest-build-provenance`) is pinned to a commit SHA; the other actions use major tags.

## Not done yet

- A real logo for the package pages.
- The SBOM step uses `@cyclonedx/cdxgen` through `pnpm dlx` and has not run yet: the first manual rehearsal on GitHub proves it.
