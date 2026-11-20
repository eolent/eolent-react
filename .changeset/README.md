# Changesets

Every pull request that changes a published package adds a changeset (`pnpm changeset`). All `@eolent/*` packages are versioned in lockstep (ADR 0004), so they sit in one `fixed` group: a release bumps every package to the same version.
