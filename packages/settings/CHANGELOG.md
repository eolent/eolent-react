# @eolent/settings

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.8.

## 0.2.0-alpha.7

### Minor Changes

- New package: the Settings screens as a frontend module for the shell: the settings of a tenant (`/settings`) and of the deployment (`/host-settings`), grouped by module, with the value that applies and whether it is set at this level; a value is changed in a dialog with a field of its type and cleared after a question. A secret setting is never shown back: its row says whether it is set and when it was changed, and _Replace_ opens an empty password field each time. English and Czech texts.
