import type { Client, paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

/** A webhook subscription as a read shows it: never with its secret (spec/events.md section 9). */
export type Subscription = JsonBody<paths["/api/v1/webhook-subscriptions/{webhookSubscriptionId}"]["get"]>;

/** The answer of a create or of a rotation: the subscription and its signing secret, the only time the secret is returned. */
export type SubscriptionWithSecret = Subscription & { readonly secret: string };

/** One delivery of an event to a subscription. */
export type Delivery = JsonBody<paths["/api/v1/webhook-deliveries"]["get"]>["items"][number];

/** Which subscriptions a page shows: the tenant's (events of the tenant) or the host's (events without a tenant, for host operators). */
export type WebhookScope = "tenant" | "host";

/** The statuses of a delivery the status filter offers (the values of the hub's conformance stub and the .NET host). */
export const deliveryStatuses = ["pending", "succeeded", "failed"] as const;

/** Statuses a host may also answer, shown with the label of the status they mean: `delivered` (an earlier name) is a success. */
export const deliveryStatusAliases: Readonly<Record<string, string>> = { delivered: "succeeded" };

/** Statuses that are shown but not offered in the filter: `delivering`, an attempt in flight. */
export const transientDeliveryStatuses = ["delivering"] as const;

/** A page of a list as the API answers it. */
export interface ListPage<T> {
  readonly items: readonly T[];
  readonly nextCursor?: string | null;
}

/** The subscriptions of a scope as the page reads them: one page, and whether the backend said there are more. */
export interface SubscriptionList {
  readonly items: readonly Subscription[];
  readonly more: boolean;
}

const oneList = (
  call: Promise<{ readonly items: readonly Subscription[]; readonly nextCursor?: string | null }>,
): Promise<SubscriptionList> =>
  call.then((answer) => ({
    items: answer.items,
    more: answer.nextCursor !== null && answer.nextCursor !== undefined,
  }));

/** What a change of a subscription may set (`PATCH`, tenant subscriptions only). */
export interface SubscriptionPatch {
  readonly url?: string;
  readonly eventTypes?: readonly string[];
  readonly active?: boolean;
}

/**
 * What a scope reads and changes. The tenant and the host operations have the same shapes and differ in their paths and permissions; the host subscriptions have no read of one subscription and no change, so
 * `get` and `update` are undefined there and the page shows the host subscription from the list, without an edit form.
 */
export interface WebhooksApi {
  readonly base: string;
  readonly manage: string;
  /**
   * The subscriptions of the scope. The list operations take no cursor (a tenant has few subscriptions), so there is one page: `more` says that a backend answered a `nextCursor` anyway, which the page shows as
   * a notice instead of offering a "load more" that could only repeat the first page.
   */
  readonly list: (signal: AbortSignal) => Promise<SubscriptionList>;
  readonly get: ((id: string, signal: AbortSignal) => Promise<Subscription>) | undefined;
  readonly create: (
    url: string,
    eventTypes: readonly string[],
    idempotencyKey: string,
  ) => Promise<SubscriptionWithSecret>;
  readonly update:
    ((subscription: Subscription, patch: SubscriptionPatch) => Promise<Subscription>) | undefined;
  readonly remove: (id: string) => Promise<true>;
  readonly rotate: (id: string) => Promise<SubscriptionWithSecret>;
  readonly deliveries: (
    subscriptionId: string,
    status: string,
    cursor: string | undefined,
    signal: AbortSignal,
  ) => Promise<ListPage<Delivery>>;
  readonly resend: (deliveryId: string) => Promise<Delivery>;
}

/** The base address and the permission of each scope. */
export const webhooksScopeInfo: Readonly<Record<WebhookScope, { base: string; manage: string }>> = {
  tenant: { base: "/webhook-subscriptions", manage: "Webhooks.Subscriptions.Manage" },
  host: { base: "/host-webhook-subscriptions", manage: "Webhooks.HostSubscriptions.Manage" },
};

const page = (cursor: string | undefined) => ({ limit: 25, ...(cursor === undefined ? {} : { cursor }) });
const filter = (subscriptionId: string, status: string) => ({
  subscriptionId,
  ...(status === "" ? {} : { status }),
});

/** The operations of a scope over a client. */
export function webhooksApi(client: Client, scope: WebhookScope): WebhooksApi {
  if (scope === "host") {
    return {
      ...webhooksScopeInfo.host,
      list: (signal) => oneList(client.get("/api/v1/host-webhook-subscriptions", { signal })),
      get: undefined,
      create: (url, eventTypes, key) =>
        client.post("/api/v1/host-webhook-subscriptions", {
          body: { url, eventTypes: [...eventTypes] },
          headers: { "Idempotency-Key": key },
        }),
      update: undefined,
      remove: (id) =>
        client
          .delete("/api/v1/host-webhook-subscriptions/{hostWebhookSubscriptionId}", {
            path: { hostWebhookSubscriptionId: id },
          })
          .then(() => true as const),
      rotate: (id) =>
        client.post("/api/v1/host-webhook-subscriptions/{hostWebhookSubscriptionId}/actions/rotate-secret", {
          path: { hostWebhookSubscriptionId: id },
        }),
      deliveries: (subscriptionId, status, cursor, signal) =>
        client.get("/api/v1/host-webhook-deliveries", {
          query: page(cursor),
          sort: ["-createdAt"],
          filter: filter(subscriptionId, status),
          signal,
        }),
      resend: (id) =>
        client.post("/api/v1/host-webhook-deliveries/{hostWebhookDeliveryId}/actions/resend", {
          path: { hostWebhookDeliveryId: id },
        }),
    };
  }
  return {
    ...webhooksScopeInfo.tenant,
    list: (signal) => oneList(client.get("/api/v1/webhook-subscriptions", { signal })),
    get: (id, signal) =>
      client.get("/api/v1/webhook-subscriptions/{webhookSubscriptionId}", {
        path: { webhookSubscriptionId: id },
        signal,
      }),
    create: (url, eventTypes, key) =>
      client.post("/api/v1/webhook-subscriptions", {
        body: { url, eventTypes: [...eventTypes] },
        headers: { "Idempotency-Key": key },
      }),
    update: (subscription, patch) =>
      client.patch("/api/v1/webhook-subscriptions/{webhookSubscriptionId}", {
        path: { webhookSubscriptionId: subscription.id },
        body: {
          ...(patch.url === undefined ? {} : { url: patch.url }),
          ...(patch.eventTypes === undefined ? {} : { eventTypes: [...patch.eventTypes] }),
          ...(patch.active === undefined ? {} : { active: patch.active }),
        },
        headers: { "If-Match": `"${subscription.version}"` },
      }),
    remove: (id) =>
      client
        .delete("/api/v1/webhook-subscriptions/{webhookSubscriptionId}", {
          path: { webhookSubscriptionId: id },
        })
        .then(() => true as const),
    rotate: (id) =>
      client.post("/api/v1/webhook-subscriptions/{webhookSubscriptionId}/actions/rotate-secret", {
        path: { webhookSubscriptionId: id },
      }),
    deliveries: (subscriptionId, status, cursor, signal) =>
      client.get("/api/v1/webhook-deliveries", {
        query: page(cursor),
        sort: ["-createdAt"],
        filter: filter(subscriptionId, status),
        signal,
      }),
    resend: (id) =>
      client.post("/api/v1/webhook-deliveries/{webhookDeliveryId}/actions/resend", {
        path: { webhookDeliveryId: id },
      }),
  };
}

/** The event types typed one per line (or separated by commas): trimmed, without empty entries and repeats. */
export function eventTypesOf(text: string): readonly string[] {
  return [
    ...new Set(
      text
        .split(/[\n,]/)
        .map((type) => type.trim())
        .filter((type) => type !== ""),
    ),
  ];
}
