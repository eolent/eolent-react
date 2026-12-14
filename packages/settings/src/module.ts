import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { HostSettingsPage, TenantSettingsPage } from "./settings.tsx";

/**
 * The frontend module of Settings: the tenant's settings (`/settings`, menu group Administration, `Settings.Settings.Read`) and the deployment's (`/host-settings`, menu group Host, `Settings.HostSettings.Read`, which
 * only host principals hold). A setting is changed in a dialog and has no page of its own. Register it with `registry.register(settingsModule())`, give the shell a `SettingsClientProvider`, and register
 * `settingsMessages` in the message catalog.
 */
export function settingsModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Settings",
    routes: [
      {
        id: "settings.tenant",
        path: "/settings",
        component: TenantSettingsPage,
        permission: "Settings.Settings.Read",
      },
      {
        id: "settings.host",
        path: "/host-settings",
        component: HostSettingsPage,
        permission: "Settings.HostSettings.Read",
        multiTenantOnly: true,
      },
    ],
    menu: [
      {
        id: "settings.menu.tenant",
        label: "settings.menu.tenant",
        route: "settings.tenant",
        order: 86,
        group: "administration",
        permission: "Settings.Settings.Read",
      },
      {
        id: "settings.menu.host",
        label: "settings.menu.host",
        route: "settings.host",
        order: 96,
        group: "host",
        permission: "Settings.HostSettings.Read",
        multiTenantOnly: true,
      },
    ],
  };
}
