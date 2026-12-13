# @eolent/webhooks

## 0.2.0-alpha.9

### Patch Changes

- Version raised with the other packages (one version for all of Eolent, hub ADR 0024); no change of its own.

## 0.2.0-alpha.8

### Patch Changes

- No change of its own; released in lockstep with `Eolent.*` 0.2.0-alpha.8.

## 0.2.0-alpha.7

### Minor Changes

- New package: the Webhooks screens as a frontend module for the shell: the webhook subscriptions of a tenant (`/webhook-subscriptions`) and of the host (`/host-webhook-subscriptions`), a new subscription with its address and event types, the signing secret shown once in a dialog that only closes when the person says it is stored (after a create and after _Rotate secret_), the open subscription changed with `If-Match` and deleted after a question, and its deliveries with a status filter and _Resend_ (the same `webhook-id`). English and Czech texts.
