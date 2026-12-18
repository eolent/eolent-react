import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { DepartmentsPage } from "./departments.tsx";
import { RolesPage } from "./roles.tsx";
import { identitySearches } from "./search.ts";
import { UsersPage } from "./users.tsx";

/**
 * The frontend module of Identity: the users (the list and `/users/:id`, which opens one) the roles (`/roles`, `/roles/:id`, with the grid of permissions) and the departments (`/departments`, `/departments/:id`, with their members), their menu entries in the group Administration, the create actions and the searches for the "Go to" palette, with the
 * permissions of the backend manifest (`Identity.*`). Register it with `registry.register(identityModule())`, give the shell an `IdentityClientProvider`, and register `identityMessages` in the message catalog.
 */
export function identityModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Identity",
    routes: [
      { id: "identity.users", path: "/users", component: UsersPage, permission: "Identity.Users.Read" },
      { id: "identity.user", path: "/users/:id", component: UsersPage, permission: "Identity.Users.Read" },
      { id: "identity.roles", path: "/roles", component: RolesPage, permission: "Identity.Roles.Read" },
      { id: "identity.role", path: "/roles/:id", component: RolesPage, permission: "Identity.Roles.Read" },
      {
        id: "identity.departments",
        path: "/departments",
        component: DepartmentsPage,
        permission: "Identity.Departments.Read",
      },
      {
        id: "identity.department",
        path: "/departments/:id",
        component: DepartmentsPage,
        permission: "Identity.Departments.Read",
      },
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
      {
        id: "identity.menu.roles",
        label: "identity.menu.roles",
        route: "identity.roles",
        order: 81,
        group: "administration",
        permission: "Identity.Roles.Read",
      },
      {
        id: "identity.menu.departments",
        label: "identity.menu.departments",
        route: "identity.departments",
        order: 82,
        group: "administration",
        permission: "Identity.Departments.Read",
      },
    ],
    create: [
      {
        id: "identity.create.user",
        label: "identity.users.invite",
        route: "identity.users",
        permission: "Identity.Users.Invite",
      },
      {
        id: "identity.create.role",
        label: "identity.roles.new",
        route: "identity.roles",
        permission: "Identity.Roles.Create",
      },
      {
        id: "identity.create.department",
        label: "identity.departments.new",
        route: "identity.departments",
        permission: "Identity.Departments.Create",
      },
    ],
    search: identitySearches,
  };
}
