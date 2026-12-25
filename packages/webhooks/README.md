# @eolent/webhooks

The screens of the Webhooks module: the webhook subscriptions of a tenant and of the host, the signing secret shown once, and the deliveries of a subscription with a resend action. It is a frontend module for the Eolent shell: it brings its routes, menu entries and permissions (the names of the backend manifest), and its texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/webhooks
```

```tsx
import { WebhooksClientProvider, webhooksMessages, webhooksModule } from "@eolent/webhooks";

registry.register(webhooksModule());
catalog.register("webhooks", webhooksMessages);
// <WebhooksClientProvider client={client}> around the shell: the client of `createClient` from @eolent/api-client
```

- _New subscription_ asks for the address and the event types (one per line, an exact type or a prefix ending in `.*`) and sends one `Idempotency-Key` per form.
- **The signing secret is shown once**: the answer of a create and of _Rotate secret_ carries it, and the page shows it in a dialog that Escape does not close, with _Copy_ and _I have stored it_; the secret stays selectable, and where the browser cannot copy (no Clipboard API, a refusal) the dialog says to select it by hand. The secret lives only in that dialog and is gone when it closes; a read of a subscription never has it.
- The open subscription (`/webhook-subscriptions/<id>`) is changed with `If-Match` (a `412` offers the current version), its secret rotated after a question, and it is deleted after a question. The host subscriptions have no change operation, so their page has no edit form.
- The deliveries of the open subscription, newest first, with a status filter and _Resend_, which sends the event again with the same `webhook-id`. A delivery being sent (`delivering`) is shown as _Sending_; `delivered`, an earlier name of `succeeded`, is shown the same as it.

## API

### `@eolent/webhooks`

- `WebhooksClientProvider` (function): Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host).
- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `useClient` (function): The client of the nearest provider.
- `WebhooksPage` (function): The webhook subscriptions of a scope (`scope`: `tenant` or `host`): the list, a new subscription, and the open one with its deliveries.
- `TenantWebhooksPage` (function): `WebhooksPage` for the tenant's subscriptions (`/webhook-subscriptions`, `/webhook-subscriptions/<id>`).
- `HostWebhooksPage` (function): `WebhooksPage` for the host's subscriptions (`/host-webhook-subscriptions`, `/host-webhook-subscriptions/<id>`), for host operators.
- `SecretDialog` (function): The dialog that shows a signing secret once: Escape does not close it, only _I have stored it_ (`onClose`). Props: `secret`, `onClose`.
- `webhooksLanguages` (value): The other languages of the Webhooks screens, one lazy file each (`messages.de.ts`, ...; German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese): register with `catalog.register("webhooks", { ...webhooksMessages, ...webhooksLanguages })`; a language is fetched when it is chosen and shows English if it cannot be.
- `webhooksMessages` (value): The texts of the Webhooks screens, by culture; every key starts with `webhooks.` (register them with `createMessageCatalog().register("webhooks", webhooksMessages)`).
- `webhooksModule` (function): The frontend module of Webhooks: `/webhook-subscriptions` and `/webhook-subscriptions/:id` (menu group Administration, `Webhooks.Subscriptions.Manage`) and `/host-webhook-subscriptions` and `/host-webhook-subscriptions/:id` (menu group Host, `Webhooks.HostSubscriptions.Manage`).
- `webhooksApi` (function): The operations of a scope over a client (`webhooksApi(client, "host")`): list (one page), read, create, change, delete, rotate the secret, the deliveries and resend; `get` and `update` are undefined for the host scope.
- `webhooksScopeInfo` (value): The base address of the pages and the permission of each scope.
- `deliveryStatuses` (value): The statuses of a delivery the filter offers: `pending`, `succeeded`, `failed`.
- `deliveryStatusAliases` (value): Statuses a host may also answer, with the status they mean (`delivered`, an earlier name, is `succeeded`).
- `transientDeliveryStatuses` (value): Statuses shown but not offered in the filter: `delivering`, an attempt in flight.
- `eventTypesOf` (function): The event types typed in a form, one per line or separated by commas: trimmed, without empty entries and repeats.
- `Subscription` (type): A webhook subscription as a read shows it: `id`, `url`, `eventTypes`, `active`, `secretSetAt`, `createdAt`, `version`; never the secret.
- `SubscriptionWithSecret` (type): The answer of a create or a rotation: the subscription and its `secret`.
- `SubscriptionList` (interface): The subscriptions of a scope as the page reads them: `items` and `more`, whether the backend said there are more (the list operations take no cursor; the page shows a notice).
- `SubscriptionPatch` (interface): What a change may set: `url`, `eventTypes`, `active`.
- `Delivery` (type): One delivery of an event: the event's id and type, the status, the attempts, the last attempt with its HTTP status and error, the next attempt.
- `ListPage` (interface): A page of a list as the API answers it.
- `WebhookScope` (type): `"tenant" | "host"`: which subscriptions a page shows.
- `WebhooksApi` (interface): What `webhooksApi` returns.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
