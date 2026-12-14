import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { tenantsSearches } from "./search.ts";
import { TenantsPage } from "./tenants.tsx";

/**
 * The frontend module of Tenants, for the people who run the installation: the list (`/tenants`) and one tenant (`/tenants/:id`), the menu entry in the group Host, the create action and the search of tenants for the "Go
 * to" palette, with the host permissions of the backend manifest (`Tenants.Tenants.*`), which only a host principal can hold: nobody else sees any of it. Register it with `registry.register(tenantsModule())`, give the
 * shell a `TenantsClientProvider`, and register `tenantsMessages` in the message catalog.
 */
export function tenantsModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Tenants",
    routes: [
      {
        id: "tenants.list",
        path: "/tenants",
        component: TenantsPage,
        permission: "Tenants.Tenants.Read",
        multiTenantOnly: true,
      },
      {
        id: "tenants.one",
        path: "/tenants/:id",
        component: TenantsPage,
        permission: "Tenants.Tenants.Read",
        multiTenantOnly: true,
      },
    ],
    menu: [
      {
        id: "tenants.menu.tenants",
        label: "tenants.menu.tenants",
        route: "tenants.list",
        order: 90,
        group: "host",
        permission: "Tenants.Tenants.Read",
        multiTenantOnly: true,
      },
    ],
    create: [
      {
        id: "tenants.create.tenant",
        label: "tenants.new",
        route: "tenants.list",
        permission: "Tenants.Tenants.Create",
        multiTenantOnly: true,
      },
    ],
    search: tenantsSearches,
  };
}
