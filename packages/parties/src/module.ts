import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { CompaniesPage } from "./companies.tsx";
import { MembershipsPage } from "./memberships.tsx";
import { RelationshipNamesPage } from "./names.tsx";
import { PeoplePage } from "./people.tsx";
import { partiesSearches } from "./search.ts";

/**
 * The frontend module of Parties: six routes (the companies and people pages also at `/companies/:id` and `/people/:id`, which open one record), four menu entries and the searches of companies and people for the "Go to" palette, with the permissions of the backend manifest (`Parties.*`). Register it with `registry.register(partiesModule())`, give the shell a
 * `PartiesClientProvider`, and register `partiesMessages` in the message catalog.
 */
export function partiesModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Parties",
    routes: [
      {
        id: "parties.companies",
        path: "/companies",
        component: CompaniesPage,
        permission: "Parties.Companies.Read",
      },
      {
        id: "parties.company",
        path: "/companies/:id",
        component: CompaniesPage,
        permission: "Parties.Companies.Read",
      },
      { id: "parties.people", path: "/people", component: PeoplePage, permission: "Parties.People.Read" },
      { id: "parties.person", path: "/people/:id", component: PeoplePage, permission: "Parties.People.Read" },
      {
        id: "parties.memberships",
        path: "/memberships",
        component: MembershipsPage,
        permission: "Parties.Memberships.Read",
      },
      {
        id: "parties.names",
        path: "/relationship-names",
        component: RelationshipNamesPage,
        permission: "Parties.Memberships.Read",
      },
    ],
    menu: [
      {
        id: "parties.menu.companies",
        label: "parties.menu.companies",
        route: "parties.companies",
        order: 30,
        group: "directory",
        permission: "Parties.Companies.Read",
      },
      {
        id: "parties.menu.people",
        label: "parties.menu.people",
        route: "parties.people",
        order: 31,
        group: "directory",
        permission: "Parties.People.Read",
      },
      {
        id: "parties.menu.memberships",
        label: "parties.menu.memberships",
        route: "parties.memberships",
        order: 32,
        group: "directory",
        permission: "Parties.Memberships.Read",
      },
      {
        id: "parties.menu.names",
        label: "parties.menu.names",
        route: "parties.names",
        order: 52,
        group: "settings",
        permission: "Parties.Memberships.Read",
      },
    ],
    create: [
      {
        id: "parties.create.company",
        label: "parties.companies.new",
        route: "parties.companies",
        permission: "Parties.Companies.Create",
      },
      {
        id: "parties.create.person",
        label: "parties.people.new",
        route: "parties.people",
        permission: "Parties.People.Create",
      },
    ],
    search: partiesSearches,
  };
}
