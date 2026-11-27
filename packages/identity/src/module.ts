import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { identitySearches } from "./search.ts";
import { UsersPage } from "./users.tsx";

/**
 * The frontend module of Identity: the users (the list and `/users/:id`, which opens one), their menu entry in the group Administration, the invite action and the search of users for the "Go to" palette, with the
 * permissions of the backend manifest (`Identity.*`). Register it with `registry.register(identityModule())`, give the shell an `IdentityClientProvider`, and register `identityMessages` in the message catalog.
 */
export function identityModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Identity",
    routes: [
      { id: "identity.users", path: "/users", component: UsersPage, permission: "Identity.Users.Read" },
      { id: "identity.user", path: "/users/:id", component: UsersPage, permission: "Identity.Users.Read" },
    ],
    menu: [
      {
        id: "identity.menu.users",
        label: "identity.menu.users",
        route: "identity.users",
        order: 80,
        group: "administration",
        permission: "Identity.Users.Read",
      },
    ],
    create: [
      {
        id: "identity.create.user",
        label: "identity.users.invite",
        route: "identity.users",
        permission: "Identity.Users.Invite",
      },
    ],
    search: identitySearches,
  };
}
