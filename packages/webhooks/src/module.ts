import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { HostWebhooksPage, TenantWebhooksPage } from "./webhooks.tsx";

/**
 * The frontend module of Webhooks: the tenant's subscriptions (`/webhook-subscriptions`, one at `/webhook-subscriptions/:id`, menu group Administration, `Webhooks.Subscriptions.Manage`) and the host's
 * (`/host-webhook-subscriptions`, `/host-webhook-subscriptions/:id`, menu group Host, `Webhooks.HostSubscriptions.Manage`). Register it with `registry.register(webhooksModule())`, give the shell a
 * `WebhooksClientProvider`, and register `webhooksMessages` in the message catalog.
 */
export function webhooksModule(): ModuleRegistration<ComponentType> {
  const tenant = "Webhooks.Subscriptions.Manage";
  const host = "Webhooks.HostSubscriptions.Manage";
  return {
    name: "Webhooks",
    routes: [
      {
        id: "webhooks.list",
        path: "/webhook-subscriptions",
        component: TenantWebhooksPage,
        permission: tenant,
      },
      {
        id: "webhooks.subscription",
        path: "/webhook-subscriptions/:id",
        component: TenantWebhooksPage,
        permission: tenant,
      },
      {
        id: "webhooks.host.list",
        path: "/host-webhook-subscriptions",
        component: HostWebhooksPage,
        permission: host,
        multiTenantOnly: true,
      },
      {
        id: "webhooks.host.subscription",
        path: "/host-webhook-subscriptions/:id",
        component: HostWebhooksPage,
        permission: host,
        multiTenantOnly: true,
      },
    ],
    menu: [
      {
        id: "webhooks.menu.tenant",
        label: "webhooks.menu.tenant",
        route: "webhooks.list",
        order: 88,
        group: "administration",
        permission: tenant,
      },
      {
        id: "webhooks.menu.host",
        label: "webhooks.menu.host",
        route: "webhooks.host.list",
        order: 98,
        group: "host",
        permission: host,
        multiTenantOnly: true,
      },
    ],
  };
}
